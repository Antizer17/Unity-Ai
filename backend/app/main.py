"""
main.py

FastAPI app for UnityAI: upload a lecture -> transcript -> structured notes ->
RAG tutor chat and auto-generated quizzes. Every route is served under both
/api/... and /... so older frontend builds keep working.
"""

import glob
import os
import re
import shutil
import threading
import traceback
import uuid
from contextlib import asynccontextmanager

from fastapi import APIRouter, BackgroundTasks, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app import storage
from app.config import (
    ALLOWED_MEDIA_EXTENSIONS,
    CORS_ORIGINS,
    GROQ_API_KEY,
    MAX_UPLOAD_MB,
    UPLOAD_DIR,
    data_path,
)
from app.llm import LLMNotConfigured
from app.notes import generate_notes_from_transcript
from app.quiz import generate_quiz
from app.rag import delete_lecture_index, get_lecture_collection, index_lecture_transcript, query_ai_tutor, query_general_tutor
from app.schema import ChatRequest, QuizRequest
from app.seed import seed_initial_data
from app.transcribe import transcribe_and_normalize

seed_initial_data()


def _index_demo_lectures() -> None:
    """Index READY lectures that have no vectors yet (e.g. the seeded demos) so chat works on them."""
    for lec in storage.list_lectures():
        if lec.get("status") != "READY":
            continue
        try:
            if get_lecture_collection(lec["id"]).count() == 0:
                index_lecture_transcript(lec["id"])
        except Exception as e:  # noqa: BLE001
            print(f"[WARN] Startup indexing skipped for {lec['id']}: {e}")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Runs in a thread: the embedding model download shouldn't block the server from starting.
    if os.getenv("SKIP_STARTUP_INDEX") != "1":
        threading.Thread(target=_index_demo_lectures, daemon=True).start()
    yield


app = FastAPI(
    title="UnityAI API",
    description="Lecture transcription, structured notes, RAG tutor chat and quizzes.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials="*" not in CORS_ORIGINS,  # browsers reject credentials with a wildcard origin
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/media", StaticFiles(directory=UPLOAD_DIR), name="media")


# ── Helpers ──────────────────────────────────────────────────────────────────

def _require_lecture(lecture_id: str) -> dict:
    if not storage.is_valid_lecture_id(lecture_id):
        raise HTTPException(status_code=400, detail="Invalid lecture id")
    lec = storage.get_lecture(lecture_id)
    if not lec:
        raise HTTPException(status_code=404, detail="Lecture not found")
    return lec


def _safe_filename(name: str) -> str:
    """Strip any directory parts and odd characters from a client-supplied filename."""
    base = os.path.basename((name or "").replace("\\", "/"))
    base = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    return base or "upload"


def _media_path_from_url(file_url: str) -> str | None:
    if file_url.startswith("/media/"):
        return os.path.join(UPLOAD_DIR, os.path.basename(file_url))
    return None


def run_processing_pipeline(lecture_id: str, media_path: str, url: str | None = None) -> None:
    """Background worker: (download) -> transcribe -> notes -> index. Marks the lecture READY or FAILED."""
    try:
        if url:
            import yt_dlp

            print(f"[AI] Downloading audio from {url} via yt-dlp...")
            with yt_dlp.YoutubeDL({"format": "bestaudio/best", "outtmpl": media_path, "quiet": True}) as ydl:
                ydl.download([url])
            if not os.path.exists(media_path):
                candidates = glob.glob(os.path.join(UPLOAD_DIR, f"{lecture_id}_audio*"))
                if not candidates:
                    raise FileNotFoundError("Downloaded audio for this link was not found on the server.")
                media_path = candidates[0]

        transcript = transcribe_and_normalize(media_path, lecture_id)
        transcript["lectureId"] = lecture_id
        storage.write_json(data_path(lecture_id, "transcript"), transcript)

        notes = generate_notes_from_transcript(transcript)
        storage.write_json(data_path(lecture_id, "notes"), notes)

        try:
            index_lecture_transcript(lecture_id)
        except Exception as rag_err:  # noqa: BLE001 - chat degrades, rest still works
            print(f"[WARN] Failed to index {lecture_id} for chat: {rag_err}")

        def _ready(lec: dict) -> None:
            lec["status"] = "READY"
            lec["duration"] = transcript.get("duration", 0.0)
            lec.pop("error", None)

        storage.update_lecture(lecture_id, _ready)
        print(f"[SUCCESS] {lecture_id} is READY")

    except Exception as e:  # noqa: BLE001
        traceback.print_exc()
        msg = str(e)

        def _failed(lec: dict) -> None:
            lec["status"] = "FAILED"
            lec["error"] = msg

        storage.update_lecture(lecture_id, _failed)


# ── Routes ───────────────────────────────────────────────────────────────────

router = APIRouter()


@router.get("/health")
def health_check():
    return {
        "status": "healthy",
        "project": "UnityAI",
        "aiConfigured": bool(GROQ_API_KEY),
    }


@router.get("/lectures")
def get_lectures():
    return {"success": True, "data": storage.list_lectures()}


@router.get("/lectures/{lecture_id}")
def get_lecture_details(lecture_id: str):
    return {"success": True, "data": _require_lecture(lecture_id)}


@router.post("/lectures")
async def create_lecture(
    background_tasks: BackgroundTasks,
    title: str = Form(..., min_length=1, max_length=200),
    description: str = Form("", max_length=5000),
    file: UploadFile = File(None),
    url: str = Form(None),
):
    """Upload a file (or give a web link) and queue transcription + notes in the background."""
    if not file and not url:
        raise HTTPException(status_code=400, detail="Provide either a file or a web link")

    lecture_id = f"lec-{uuid.uuid4().hex[:12]}"

    if file:
        filename = _safe_filename(file.filename)
        if os.path.splitext(filename)[1].lower() not in ALLOWED_MEDIA_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type. Allowed: {', '.join(sorted(ALLOWED_MEDIA_EXTENSIONS))}",
            )
        stored_name = f"{lecture_id}_{filename}"
        media_path = os.path.join(UPLOAD_DIR, stored_name)
        limit = MAX_UPLOAD_MB * 1024 * 1024
        written = 0
        try:
            with open(media_path, "wb") as out:
                while chunk := await file.read(1024 * 1024):
                    written += len(chunk)
                    if written > limit:
                        raise HTTPException(status_code=413, detail=f"File is larger than {MAX_UPLOAD_MB} MB")
                    out.write(chunk)
        except BaseException:
            if os.path.exists(media_path):
                os.remove(media_path)
            raise
        file_url = f"/media/{stored_name}"
    else:
        url = url.strip()
        if not re.match(r"^https?://", url):
            raise HTTPException(status_code=400, detail="The link must start with http:// or https://")
        media_path = os.path.join(UPLOAD_DIR, f"{lecture_id}_audio.m4a")
        file_url = url

    now = storage.now_iso()
    lecture = {
        "id": lecture_id,
        "title": title.strip(),
        "description": description.strip(),
        "fileUrl": file_url,
        "thumbnailUrl": None,
        "duration": 0.0,
        "status": "PROCESSING",
        "userId": "user-001",
        "createdAt": now,
        "updatedAt": now,
    }
    storage.add_lecture(lecture)
    background_tasks.add_task(run_processing_pipeline, lecture_id, media_path, url)
    return {"success": True, "data": lecture}


@router.delete("/lectures/{lecture_id}")
def delete_lecture(lecture_id: str):
    """Delete a lecture with its transcript, notes, quiz, search index and uploaded media."""
    lec = _require_lecture(lecture_id)
    storage.remove_lecture(lecture_id)
    delete_lecture_index(lecture_id)
    for path in glob.glob(os.path.join(UPLOAD_DIR, f"{lecture_id}_*")):
        os.remove(path)
    return {"success": True, "data": {"id": lec["id"]}}


@router.get("/lectures/{lecture_id}/transcript")
def get_lecture_transcript(lecture_id: str):
    _require_lecture(lecture_id)
    data = storage.read_json(data_path(lecture_id, "transcript"))
    if data is None:
        raise HTTPException(status_code=404, detail="Transcript not found or still processing")
    return {"success": True, "data": data}


@router.get("/lectures/{lecture_id}/notes")
def get_lecture_notes(lecture_id: str):
    _require_lecture(lecture_id)
    data = storage.read_json(data_path(lecture_id, "notes"))
    if data is None:
        raise HTTPException(status_code=404, detail="Notes not found or still processing")
    return {"success": True, "data": data}


@router.post("/lectures/{lecture_id}/notes/regenerate")
def regenerate_notes(lecture_id: str):
    _require_lecture(lecture_id)
    transcript = storage.read_json(data_path(lecture_id, "transcript"))
    if transcript is None:
        raise HTTPException(status_code=404, detail="Transcript not found. Process the lecture first.")
    try:
        notes = generate_notes_from_transcript(transcript)
        storage.write_json(data_path(lecture_id, "notes"), notes)
        index_lecture_transcript(lecture_id)
        return {"success": True, "data": notes}
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Notes regeneration failed: {e}")


@router.post("/lectures/{lecture_id}/retry")
def retry_lecture_processing(lecture_id: str, background_tasks: BackgroundTasks):
    lec = _require_lecture(lecture_id)
    file_url = lec.get("fileUrl", "")
    url = None
    if file_url.startswith(("http://", "https://")):
        url = file_url
        media_path = os.path.join(UPLOAD_DIR, f"{lecture_id}_audio.m4a")
    else:
        media_path = _media_path_from_url(file_url)
        if not media_path or not os.path.exists(media_path):
            raise HTTPException(
                status_code=400,
                detail="The original media file is no longer on the server. Please upload it again.",
            )

    def _processing(l: dict) -> None:
        l["status"] = "PROCESSING"
        l.pop("error", None)

    updated = storage.update_lecture(lecture_id, _processing)
    background_tasks.add_task(run_processing_pipeline, lecture_id, media_path, url)
    return {"success": True, "data": updated}


# ── Quiz ─────────────────────────────────────────────────────────────────────

@router.get("/lectures/{lecture_id}/quiz")
def get_quiz(lecture_id: str):
    _require_lecture(lecture_id)
    quiz = storage.read_json(data_path(lecture_id, "quiz"))
    if quiz is None:
        raise HTTPException(status_code=404, detail="No quiz yet for this lecture")
    return {"success": True, "data": quiz}


@router.post("/lectures/{lecture_id}/quiz")
def create_quiz(lecture_id: str, body: QuizRequest | None = None):
    """Generate (or regenerate) a multiple-choice quiz from the lecture's notes and transcript."""
    lec = _require_lecture(lecture_id)
    if lec.get("status") != "READY":
        raise HTTPException(status_code=409, detail="The lecture is still processing")
    transcript = storage.read_json(data_path(lecture_id, "transcript"))
    if transcript is None:
        raise HTTPException(status_code=404, detail="Transcript not found")
    notes = storage.read_json(data_path(lecture_id, "notes"))
    try:
        quiz = generate_quiz(lecture_id, transcript, notes, (body or QuizRequest()).num_questions)
    except LLMNotConfigured as e:
        raise HTTPException(status_code=503, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"Quiz generation failed: {e}")
    storage.write_json(data_path(lecture_id, "quiz"), quiz)
    return {"success": True, "data": quiz}


# ── Chat ─────────────────────────────────────────────────────────────────────

@router.post("/chat")
def chat_with_tutor(request: ChatRequest):
    """RAG chat: answers from the lecture's transcript/notes and returns clickable timestamps."""
    _require_lecture(request.lecture_id)
    return {"success": True, "data": query_ai_tutor(request.lecture_id, request.question)}


@router.post("/chat/general")
def chat_general(request: ChatRequest):
    """General study chat with no lecture context (guest page)."""
    return {"success": True, "data": query_general_tutor(request.question)}


@app.get("/", include_in_schema=False)
def root():
    return health_check()


app.include_router(router, prefix="/api")
app.include_router(router, include_in_schema=False)  # legacy un-prefixed routes

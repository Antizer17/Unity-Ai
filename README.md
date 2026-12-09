# 🎓 UnityAI: turn any lecture into a study session

Upload a lecture recording (audio or video). UnityAI gives you:

- 📝 **A timestamped transcript.** Click any line to jump the video there.
- 📚 **Structured notes** split into topics, each linked to the moment it was taught.
- 💬 **An AI tutor** that answers questions using only the lecture and cites timestamps you can click.
- ✅ **Auto-generated quizzes.** Get one wrong and a "Rewatch" button takes you to the explanation.

> **Live demo:** https://unity-ai-alpha.vercel.app · **API docs:** https://unityai-backend.onrender.com/docs
>
> _The free backend sleeps when idle, so the first request can take ~50 s to wake it up._

---

## Contents

1. [How it works](#how-it-works)
2. [Quick start (5 minutes)](#quick-start-5-minutes)
3. [Architecture](#architecture)
4. [Data schema](#data-schema)
5. [API reference](#api-reference)
6. [Deploying](#deploying)
7. [Project structure](#project-structure)
8. [Testing](#testing)
9. [Troubleshooting](#troubleshooting)
10. [Team](#team)

---

## How it works

```mermaid
flowchart LR
    A[🎥 Upload file<br/>or paste link] --> B[🎙️ Transcribe<br/>Whisper large-v3]
    B --> C[📝 Generate notes<br/>LLM, JSON mode]
    C --> D[🔎 Index<br/>ChromaDB embeddings]
    D --> E((READY))
    E --> F[💬 Ask the tutor]
    E --> G[✅ Take a quiz]
    E --> H[▶️ Watch with<br/>synced notes]
```

1. **Upload.** The file is saved on the server and the lecture shows up right away as `PROCESSING`. (Link uploads with `yt-dlp` also work, but they're hidden in the UI by default; see the note on YouTube links below.)
2. **Transcribe.** Groq Whisper returns timestamped segments. Files over 24 MB are split into 10-minute chunks, transcribed one by one, and stitched back together with the correct time offsets.
3. **Notes.** An LLM groups the transcript into 3–6 topics with start and end times. Long lectures are processed in two halves so they fit the model's context window.
4. **Index.** Notes and transcript chunks are embedded (`all-MiniLM-L6-v2`) and stored in ChromaDB.
5. **Tutor.** Each question finds the 5 most relevant chunks, and the LLM answers from them and returns clickable timestamps.
6. **Quiz.** The LLM writes multiple-choice questions from the notes and transcript. The backend checks every question (exactly 4 options and a valid answer), keeps timestamps within the lecture's length, and shuffles the options so the correct answer isn't always in the same position.

---

## Quick start (5 minutes)

**You need:** Python 3.10+, Node.js 20+, [ffmpeg](https://ffmpeg.org/download.html) (only for files over 24 MB), and a **free Groq API key** from <https://console.groq.com/keys>.

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate      macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # then open .env and paste your GROQ_API_KEY
uvicorn app.main:app --reload --port 8000
```

Open <http://localhost:8000/docs> to see the interactive API docs.

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local  # points at http://localhost:8000/api
npm run dev
```

Open <http://localhost:3000>. Four demo lectures are already loaded, so you can try notes, chat and quizzes without uploading anything.

### Or run everything with Docker

```bash
cp backend/.env.example backend/.env   # add your GROQ_API_KEY
docker compose up --build
```

---

## Architecture

```mermaid
flowchart TB
    subgraph Browser
        UI[Next.js 16 app<br/>React 19 · Tailwind 4]
    end

    subgraph Backend["FastAPI backend"]
        API[REST API<br/>/api/*]
        BG[Background worker<br/>transcribe → notes → index]
        STORE[(JSON store<br/>lectures, transcripts,<br/>notes, quizzes)]
        VEC[(ChromaDB<br/>vector index)]
        MEDIA[(Media files<br/>/media/*)]
    end

    subgraph Groq["Groq cloud"]
        WHISPER[Whisper large-v3]
        LLM[LLM with model fallback<br/>gpt-oss-120b → gpt-oss-20b → llama-3.3-70b]
    end

    UI -- fetch --> API
    UI -- video stream --> MEDIA
    API --> STORE
    API --> BG
    BG --> WHISPER
    BG --> LLM
    BG --> VEC
    API -- tutor / quiz --> LLM
    API -- retrieve --> VEC
```

| Layer | Tech | Why |
|---|---|---|
| Frontend | Next.js 16, React 19, Tailwind 4, Framer Motion, react-player | A video player synced to notes, transcript, chat and quiz |
| API | FastAPI + Pydantic | Request validation, auto-generated `/docs` |
| Speech-to-text | Groq Whisper large-v3 | Fast, cheap, word-level timestamps |
| LLM | Groq (`gpt-oss-120b` with automatic fallbacks) | If Groq retires a model, the next one in the list is used |
| Retrieval | ChromaDB + MiniLM embeddings | Runs inside the backend, no separate vector database to host |
| Storage | Atomic JSON files under `DATA_DIR` | No database to set up; mount one volume to persist everything |

---

## Data schema

Everything is stored under `DATA_DIR` (default `backend/data`):

```
data/
├── lectures.json              # list of Lecture
├── {lectureId}_transcript.json
├── {lectureId}_notes.json
├── {lectureId}_quiz.json
├── chroma/                    # vector index (one collection per lecture)
└── media/                     # uploaded / downloaded audio & video
```

```mermaid
erDiagram
    LECTURE ||--o| TRANSCRIPT : has
    LECTURE ||--o| NOTES : has
    LECTURE ||--o| QUIZ : has
    TRANSCRIPT ||--|{ SEGMENT : contains
    NOTES ||--|{ NOTE_SECTION : contains
    QUIZ ||--|{ QUIZ_QUESTION : contains

    LECTURE {
        string id PK "lec-1a2b3c4d5e6f"
        string title
        string description
        string fileUrl "/media/... or https://..."
        float duration "seconds"
        enum status "PROCESSING | READY | FAILED"
        string error "set when FAILED"
        string createdAt "ISO 8601"
        string updatedAt "ISO 8601"
    }
    TRANSCRIPT {
        string lectureId FK
        float duration
        string language "en"
        string fullText
    }
    SEGMENT {
        string id "seg-0"
        float startTime
        float endTime
        string text
    }
    NOTES {
        string id
        string lectureId FK
        string content "overall summary"
        string generatedAt
    }
    NOTE_SECTION {
        string id
        string title
        string content "markdown"
        float startTimestamp
        float endTimestamp
        int orderIndex
        string technical_details "formulas / pseudocode"
    }
    QUIZ {
        string lectureId FK
        string generatedAt
    }
    QUIZ_QUESTION {
        string id "q-0"
        string question
        string_array options "exactly 4"
        int answerIndex
        string explanation
        float timestamp "where the answer is taught"
    }
```

The Pydantic models are in [`backend/app/schema.py`](backend/app/schema.py), and the matching TypeScript types are in [`frontend/src/types/index.ts`](frontend/src/types/index.ts).

**Lecture lifecycle:**

```mermaid
stateDiagram-v2
    [*] --> PROCESSING: upload / link
    PROCESSING --> READY: transcript + notes saved
    PROCESSING --> FAILED: any step errors
    FAILED --> PROCESSING: POST /retry
    READY --> [*]: DELETE
```

---

## API reference

Every endpoint is under `/api`. All responses look like `{ "success": true, "data": ... }`, and errors look like `{ "detail": "..." }`. You can try them all at `/docs`.

| Method | Endpoint | What it does |
|---|---|---|
| `GET` | `/api/health` | Status, plus whether the AI key is configured |
| `GET` | `/api/lectures` | List all lectures |
| `POST` | `/api/lectures` | Upload a lecture. Form fields: `title`, `description`, and either `file` or `url` |
| `GET` | `/api/lectures/{id}` | One lecture (poll this while it's `PROCESSING`) |
| `DELETE` | `/api/lectures/{id}` | Delete the lecture and everything generated from it |
| `POST` | `/api/lectures/{id}/retry` | Re-run processing for a `FAILED` lecture |
| `GET` | `/api/lectures/{id}/transcript` | Timestamped transcript |
| `GET` | `/api/lectures/{id}/notes` | Structured notes |
| `POST` | `/api/lectures/{id}/notes/regenerate` | Regenerate the notes |
| `GET` | `/api/lectures/{id}/quiz` | The last generated quiz |
| `POST` | `/api/lectures/{id}/quiz` | Generate a new quiz. Body: `{ "num_questions": 5 }` (1–15) |
| `POST` | `/api/chat` | Ask the tutor. Body: `{ "lecture_id": "...", "question": "..." }` |
| `POST` | `/api/chat/general` | General study chat with no lecture context |

Example:

```bash
curl -X POST http://localhost:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"lecture_id": "lec-001", "question": "Why is ReLU popular?"}'
```

---

## Deploying

The free setup is the **backend on Render** (Docker) and the **frontend on Vercel**.

### Backend → Render

1. Push this repo to GitHub.
2. On [render.com](https://render.com), click **New → Blueprint** and pick the repo. It reads [`render.yaml`](render.yaml).
3. Set `GROQ_API_KEY` when Render asks for it.
4. When it's live, check `https://<your-service>.onrender.com/api/health`. It should show `"aiConfigured": true`.

> Render's free plan sleeps after 15 minutes without traffic (the first request after that takes about 30 seconds) and has no persistent disk, so uploads are lost on redeploy. The demo lectures are recreated on every start. For permanent storage, use a paid plan and uncomment the `disk` block in `render.yaml`. Any Docker host also works (Railway, Fly.io, Hugging Face Spaces): mount a volume at `/data`.

### Frontend → Vercel

1. On [vercel.com](https://vercel.com), click **Add New → Project**, import the repo, and set **Root Directory** to `frontend`.
2. Add the environment variable `NEXT_PUBLIC_API_URL` = `https://<your-service>.onrender.com/api`.
3. Click **Deploy**.
4. Optional: lock the backend down by setting `CORS_ORIGINS` on Render to your Vercel URL.

### Environment variables

| Variable | Where | Default | Description |
|---|---|---|---|
| `GROQ_API_KEY` | backend | (none, **required**) | Used for Whisper and the LLM |
| `GROQ_MODEL` | backend | `openai/gpt-oss-120b` | First model to try |
| `DATA_DIR` | backend | `backend/data` (`/data` in Docker) | Where all lecture data is stored |
| `CORS_ORIGINS` | backend | `*` | Comma-separated list of allowed frontend URLs |
| `MAX_UPLOAD_MB` | backend | `500` | Upload size limit |
| `NEXT_PUBLIC_API_URL` | frontend | `http://localhost:8000/api` | Backend URL |
| `NEXT_PUBLIC_ENABLE_LINK_UPLOADS` | frontend | `false` | Show the "Paste a link" (YouTube) option on the upload page |

---

## Project structure

```
Unity-Ai/
├── backend/
│   ├── app/
│   │   ├── main.py         # FastAPI routes + background processing pipeline
│   │   ├── config.py       # all settings, read from environment variables
│   │   ├── storage.py      # atomic, lock-protected JSON store
│   │   ├── transcribe.py   # Groq Whisper + chunking for large files
│   │   ├── notes.py        # transcript → structured notes
│   │   ├── rag.py          # ChromaDB indexing + tutor chat
│   │   ├── quiz.py         # quiz generation + validation
│   │   ├── llm.py          # Groq client with model fallback
│   │   ├── schema.py       # Pydantic data models
│   │   └── seed.py         # demo lectures
│   ├── tests/              # pytest suite (no API key needed)
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── app/            # pages: landing, dashboard, lectures, lecture detail, chat
│       ├── components/     # lecture/ (player, notes, chat, quiz, transcript), layout/, ui/
│       ├── lib/api.ts      # typed API client
│       └── types/          # shared TypeScript types
├── docker-compose.yml
└── render.yaml
```

---

## Testing

```bash
cd backend
pip install pytest httpx
pytest -q
```

The tests replace Groq and ChromaDB with fakes, so they run offline in under a second. They cover uploads (including blocking `../` in filenames and rejecting unsupported file types), the full processing pipeline, failure handling, deletion cleanup, quiz validation, and the legacy routes without the `/api` prefix.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Chat says *"AI service is not configured"* | `GROQ_API_KEY` is missing. Check `/api/health`. |
| A lecture is stuck on `FAILED` | The error message appears in the Notes tab. Fix the cause, then click **Retry Processing**. |
| Large files fail to transcribe | Install `ffmpeg` (the Docker image already includes it). |
| The frontend shows network errors | Check that `NEXT_PUBLIC_API_URL` points at the backend and that `CORS_ORIGINS` allows your frontend URL. |
| YouTube link fails with *"Sign in to confirm you're not a bot"* | YouTube blocks downloads from cloud servers. That's why link uploads are hidden by default. Download the video and upload the file instead. Links usually do work when you run the backend on your own computer (set `NEXT_PUBLIC_ENABLE_LINK_UPLOADS=true`). |
| The first chat answer is slow locally | The embedding model (~80 MB) downloads on first use. The Docker image includes it already. |

---

## Team

Built for the **Cybernauts 2026** hackathon, then extended:

- **Farhan Tanvir** ([@farhantanvir3-sudo](https://github.com/farhantanvir3-sudo)): Next.js frontend, video player, ChromaDB semantic RAG
- **Sameer**: original transcription pipeline, notes backend, UI redesign, Railway setup
- **Naeem** ([@NaeemAriful](https://github.com/NaeemAriful)): first AI tutor (RAG + timestamp citations) and chunked large-file transcription; later the v2 work: quiz generation, storage and security hardening, tests, Docker deployment, and this documentation

"""
config.py

Single place for runtime settings. Everything is read from environment
variables so the same code runs locally and on a host with a mounted volume.
"""

import os
from dotenv import load_dotenv

load_dotenv()

BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Where lectures.json, transcripts, notes, quizzes and the Chroma index live.
# Point this at a persistent volume in production (e.g. /data on Railway).
DATA_DIR = os.path.abspath(os.getenv("DATA_DIR", os.path.join(BACKEND_ROOT, "data")))

# Where uploaded / downloaded media is stored so the player can stream it.
UPLOAD_DIR = os.path.abspath(os.getenv("UPLOAD_DIR", os.path.join(DATA_DIR, "media")))

CHROMA_DIR = os.path.join(DATA_DIR, "chroma")
LECTURES_FILE = os.path.join(DATA_DIR, "lectures.json")

# Comma-separated list of allowed frontend origins. "*" allows any origin.
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "500"))

ALLOWED_MEDIA_EXTENSIONS = {
    ".mp3", ".mp4", ".m4a", ".wav", ".webm", ".ogg", ".flac", ".mov", ".mkv", ".mpeg", ".mpga",
}

GROQ_API_KEY = os.getenv("GROQ_API_KEY")

for _d in (DATA_DIR, UPLOAD_DIR, CHROMA_DIR):
    os.makedirs(_d, exist_ok=True)


def data_path(lecture_id: str, kind: str) -> str:
    """Path of a per-lecture JSON artifact, e.g. data_path('lec-1', 'notes')."""
    return os.path.join(DATA_DIR, f"{lecture_id}_{kind}.json")

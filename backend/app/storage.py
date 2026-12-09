"""
storage.py

Small JSON-file store. Writes are atomic (temp file + os.replace) and guarded
by a lock, so the upload request and the background worker can't corrupt
lectures.json by writing at the same time.
"""

import json
import os
import re
import tempfile
import threading
from datetime import datetime, timezone
from typing import Any, Callable, Optional

from app.config import LECTURES_FILE, data_path

_lock = threading.RLock()

LECTURE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def is_valid_lecture_id(lecture_id: str) -> bool:
    return bool(LECTURE_ID_RE.match(lecture_id or ""))


def read_json(path: str, default: Any = None) -> Any:
    if not os.path.exists(path):
        return default
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError):
        return default


def write_json(path: str, data: Any) -> None:
    directory = os.path.dirname(path)
    os.makedirs(directory, exist_ok=True)
    with _lock:
        fd, tmp = tempfile.mkstemp(dir=directory, suffix=".tmp")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
            os.replace(tmp, path)
        except BaseException:
            if os.path.exists(tmp):
                os.remove(tmp)
            raise


# ── Lectures ─────────────────────────────────────────────────────────────────

def list_lectures() -> list:
    return read_json(LECTURES_FILE, default=[]) or []


def get_lecture(lecture_id: str) -> Optional[dict]:
    return next((l for l in list_lectures() if l["id"] == lecture_id), None)


def add_lecture(lecture: dict) -> None:
    with _lock:
        lectures = list_lectures()
        lectures.insert(0, lecture)
        write_json(LECTURES_FILE, lectures)


def update_lecture(lecture_id: str, mutate: Callable[[dict], None]) -> Optional[dict]:
    """Read-modify-write a single lecture under the lock. Returns the updated lecture."""
    with _lock:
        lectures = list_lectures()
        for lec in lectures:
            if lec["id"] == lecture_id:
                mutate(lec)
                lec["updatedAt"] = now_iso()
                write_json(LECTURES_FILE, lectures)
                return lec
    return None


def remove_lecture(lecture_id: str) -> Optional[dict]:
    with _lock:
        lectures = list_lectures()
        target = next((l for l in lectures if l["id"] == lecture_id), None)
        if target is None:
            return None
        write_json(LECTURES_FILE, [l for l in lectures if l["id"] != lecture_id])
    for kind in ("transcript", "notes", "quiz"):
        p = data_path(lecture_id, kind)
        if os.path.exists(p):
            os.remove(p)
    return target

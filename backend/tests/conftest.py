import os
import sys
import tempfile

# Isolated data dir, no API key, no background embedding download — set before the app is imported.
os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="unityai-test-")
os.environ["SKIP_STARTUP_INDEX"] = "1"
os.environ.pop("GROQ_API_KEY", None)
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import pytest
from fastapi.testclient import TestClient

from app import main


@pytest.fixture()
def client(monkeypatch):
    # Never call Groq / Chroma from tests.
    monkeypatch.setattr(main, "index_lecture_transcript", lambda lecture_id: True)
    monkeypatch.setattr(main, "delete_lecture_index", lambda lecture_id: None)
    return TestClient(main.app)

import os

from app import main
from app.config import UPLOAD_DIR
from app.quiz import build_quiz

TRANSCRIPT = {"segments": [{"id": "s0", "text": "ReLU outputs max(0, x).", "startTime": 0.0, "endTime": 30.0}]}


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["aiConfigured"] is False


def test_seeded_lectures_all_have_transcripts(client):
    lectures = client.get("/api/lectures").json()["data"]
    assert {l["id"] for l in lectures} >= {"lec-001", "lec-002", "lec-003", "lec-004"}
    for lec in lectures:
        assert client.get(f"/api/lectures/{lec['id']}/transcript").status_code == 200
        assert client.get(f"/api/lectures/{lec['id']}/notes").status_code == 200


def test_legacy_unprefixed_routes_still_work(client):
    assert client.get("/lectures/lec-001").status_code == 200


def test_unknown_and_invalid_ids(client):
    assert client.get("/api/lectures/nope").status_code == 404
    assert client.get("/api/lectures/..%2F..%2Fetc").status_code in (400, 404)


def test_upload_rejects_bad_extension(client):
    r = client.post("/api/lectures", data={"title": "x"}, files={"file": ("evil.exe", b"MZ", "application/octet-stream")})
    assert r.status_code == 400


def test_upload_sanitizes_filename_and_runs_pipeline(client, monkeypatch):
    calls = []
    monkeypatch.setattr(main, "transcribe_and_normalize", lambda path, lid: calls.append(path) or {**TRANSCRIPT, "duration": 30.0})
    monkeypatch.setattr(main, "generate_notes_from_transcript", lambda t: {"id": "n", "lectureId": "x", "content": "", "sections": [], "generatedAt": ""})

    r = client.post(
        "/api/lectures",
        data={"title": "  My lecture "},
        files={"file": ("../../../etc/talk.mp3", b"fake-audio", "audio/mpeg")},
    )
    assert r.status_code == 200, r.text
    lec = r.json()["data"]
    assert lec["title"] == "My lecture"
    assert lec["fileUrl"].startswith("/media/") and ".." not in lec["fileUrl"]
    # file landed inside UPLOAD_DIR
    assert os.path.dirname(os.path.abspath(calls[0])) == os.path.abspath(UPLOAD_DIR)

    # background task ran inside TestClient
    detail = client.get(f"/api/lectures/{lec['id']}").json()["data"]
    assert detail["status"] == "READY" and detail["duration"] == 30.0

    # delete cleans everything up
    assert client.delete(f"/api/lectures/{lec['id']}").status_code == 200
    assert client.get(f"/api/lectures/{lec['id']}").status_code == 404
    assert not os.path.exists(calls[0])


def test_pipeline_failure_marks_lecture_failed(client, monkeypatch):
    def boom(path, lid):
        raise RuntimeError("whisper down")

    monkeypatch.setattr(main, "transcribe_and_normalize", boom)
    r = client.post("/api/lectures", data={"title": "t"}, files={"file": ("a.wav", b"x", "audio/wav")})
    lec = client.get(f"/api/lectures/{r.json()['data']['id']}").json()["data"]
    assert lec["status"] == "FAILED" and "whisper down" in lec["error"]


def test_quiz_without_api_key_returns_503(client):
    r = client.post("/api/lectures/lec-001/quiz", json={"num_questions": 3})
    assert r.status_code == 503


def test_quiz_endpoint_with_fake_llm(client, monkeypatch):
    fake = {"lectureId": "lec-001", "questions": [], "generatedAt": "now"}
    monkeypatch.setattr(main, "generate_quiz", lambda *a: {**fake, "questions": [{"id": "q-0"}]})
    assert client.post("/api/lectures/lec-001/quiz", json={}).status_code == 200
    assert client.get("/api/lectures/lec-001/quiz").json()["data"]["questions"][0]["id"] == "q-0"


def test_build_quiz_validates_and_shuffles():
    raw = {"questions": [
        {"question": "What does ReLU output?", "options": ["max(0,x)", "x^2", "sin x", "1/x"], "answerIndex": 0, "explanation": "", "timestamp": 999},
        {"question": "bad", "options": ["only", "three", "opts"], "answerIndex": 0},
        {"question": "bad index", "options": ["a", "b", "c", "d"], "answerIndex": 7},
    ]}
    quiz = build_quiz("lec-x", raw, TRANSCRIPT)
    assert len(quiz["questions"]) == 1
    q = quiz["questions"][0]
    assert q["options"][q["answerIndex"]] == "max(0,x)"   # answer tracked through shuffle
    assert q["timestamp"] == 30.0                         # clamped to lecture length


def test_chat_rejects_empty_question(client):
    assert client.post("/api/chat", json={"lecture_id": "lec-001", "question": ""}).status_code == 422

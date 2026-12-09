"""
quiz.py

Generates a multiple-choice quiz from a lecture's notes and transcript.
Each question points back to the moment in the lecture that answers it, so a
student who gets it wrong can jump straight to the explanation.
"""

import json
import random

from pydantic import ValidationError

from app.llm import call_groq_chat
from app.schema import Quiz, QuizQuestion
from app.storage import now_iso

MAX_CONTEXT_CHARS = 24_000


def _build_context(transcript: dict, notes: dict | None) -> str:
    parts = []
    if notes and notes.get("sections"):
        parts.append("STUDY NOTES:")
        for s in notes["sections"]:
            parts.append(
                f"## {s.get('title', '')} [{s.get('startTimestamp', 0):.0f}s-{s.get('endTimestamp', 0):.0f}s]\n"
                f"{s.get('content', '')}"
            )
    parts.append("\nTRANSCRIPT:")
    for seg in transcript.get("segments", []):
        parts.append(f"[{float(seg.get('startTime', 0)):.0f}s] {seg.get('text', '')}")
    text = "\n".join(parts)
    return text[:MAX_CONTEXT_CHARS]


SYSTEM_PROMPT = (
    "You write multiple-choice quiz questions that test understanding of a lecture. "
    "Use ONLY facts stated in the provided material. Output a JSON object exactly like:\n"
    '{"questions": [{"question": "...", "options": ["A", "B", "C", "D"], '
    '"answerIndex": 0, "explanation": "one or two sentences", "timestamp": 42.0}]}\n'
    "Rules: exactly 4 options per question, one correct answer, plausible distractors, "
    "no 'all of the above'. 'timestamp' is the second in the lecture where the answer is "
    "explained, taken from the material. Vary the topics covered."
)


def generate_quiz(lecture_id: str, transcript: dict, notes: dict | None, num_questions: int = 5) -> dict:
    if not transcript.get("segments"):
        raise ValueError("This lecture has no transcript to build a quiz from.")

    context = _build_context(transcript, notes)
    response = call_groq_chat(
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": f"Write {num_questions} questions.\n\n{context}"},
        ],
        temperature=0.4,
        response_format={"type": "json_object"},
    )
    raw = json.loads(response.choices[0].message.content)
    return build_quiz(lecture_id, raw, transcript)


def build_quiz(lecture_id: str, raw: dict, transcript: dict) -> dict:
    """Validate the LLM output, drop malformed questions, clamp timestamps."""
    duration = max((float(s.get("endTime", 0)) for s in transcript.get("segments", [])), default=0.0)
    questions = []
    for i, q in enumerate(raw.get("questions", []) if isinstance(raw, dict) else []):
        try:
            item = QuizQuestion(id=f"q-{i}", **q)
        except (ValidationError, TypeError):
            continue
        if len(item.options) != 4 or not 0 <= item.answerIndex < 4:
            continue
        if item.timestamp is not None:
            item.timestamp = min(max(item.timestamp, 0.0), duration or item.timestamp)
        questions.append(item)

    if not questions:
        raise ValueError("The AI did not return any usable quiz questions. Please try again.")

    # Shuffle options so the correct answer isn't always in the same slot.
    rng = random.Random(lecture_id)
    for q in questions:
        correct = q.options[q.answerIndex]
        rng.shuffle(q.options)
        q.answerIndex = q.options.index(correct)

    return Quiz(lectureId=lecture_id, questions=questions, generatedAt=now_iso()).model_dump()

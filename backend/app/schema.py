"""
schema.py

Pydantic validation schemas for transcript and notes data structures.
Adapted from feat/backend-integration branch (Person B) to work with
our existing JSON field naming conventions.
"""

from pydantic import BaseModel, Field
from typing import List, Literal, Optional


# ==========================================
# 0. LECTURE SCHEMA
# ==========================================

LectureStatus = Literal["PROCESSING", "READY", "FAILED"]


class Lecture(BaseModel):
    """A lecture record as stored in lectures.json and returned by the API."""
    id: str = Field(..., description="Lecture id, e.g. 'lec-1734000000'")
    title: str
    description: str = ""
    fileUrl: str = Field(..., description="Backend-relative media path (/media/...) or an external URL")
    thumbnailUrl: Optional[str] = None
    duration: float = Field(0.0, description="Length in seconds, filled in after transcription")
    status: LectureStatus = "PROCESSING"
    userId: str = "user-001"
    createdAt: str
    updatedAt: str
    error: Optional[str] = None


# ==========================================
# 1. TRANSCRIPT SCHEMAS
# ==========================================

class UtteranceSegment(BaseModel):
    """A single timestamped segment from the transcription."""
    id: str = Field(..., description="Segment identifier (e.g., 'seg-0')")
    startTime: float = Field(..., description="Start time of the segment in seconds")
    endTime: float = Field(..., description="End time of the segment in seconds")
    text: str = Field(..., description="The transcribed text")


class CanonicalTranscript(BaseModel):
    """
    Validated transcript structure matching our frontend's Transcript interface.
    Used to validate data from the transcription pipeline before storage.
    """
    lecture_id: str = Field(..., description="Unique identifier for the lecture")
    duration: float = Field(0.0, description="Total duration in seconds")
    language: str = Field("en", description="Detected language code")
    fullText: Optional[str] = Field(None, description="Continuous full text of the lecture")
    segments: List[UtteranceSegment] = Field(default_factory=list, description="List of timestamped text segments")


# ==========================================
# 2. STRUCTURED NOTES SCHEMAS
# ==========================================

class NoteSection(BaseModel):
    """A single topic section within the generated study notes."""
    id: str = Field(..., description="Section identifier")
    title: str = Field(..., description="Short topic title")
    content: str = Field(..., description="Markdown-formatted study notes for this section")
    startTimestamp: float = Field(0.0, description="Start timestamp in seconds")
    endTimestamp: float = Field(0.0, description="End timestamp in seconds")
    orderIndex: int = Field(0, description="Ordering index for display")
    technical_details: Optional[str] = Field("", description="Reconstructed pseudocode or formulas")


class StructuredNotes(BaseModel):
    """
    Validated notes structure matching our frontend's Note interface.
    Used to validate data from the notes generation pipeline before storage.
    """
    id: str = Field(..., description="Notes identifier")
    lectureId: str = Field(..., description="Unique identifier matching parent transcript")
    content: str = Field("", description="Brief overall summary of the notes")
    sections: List[NoteSection] = Field(default_factory=list, description="Structured topic sections")
    generatedAt: str = Field("", description="ISO timestamp of when notes were generated")


# ==========================================
# 3. CHAT / RAG REQUEST SCHEMAS
# ==========================================

class ChatRequest(BaseModel):
    """Request body for the AI tutor chat endpoint."""
    lecture_id: str = Field(..., description="The lecture to query against")
    question: str = Field(..., min_length=1, max_length=2000, description="The student's question")


class TimestampReference(BaseModel):
    """A timestamp reference returned by the RAG pipeline."""
    start: float = Field(..., description="Start time in seconds")
    end: float = Field(..., description="End time in seconds")
    formatted: str = Field("", description="Human-readable time (e.g., [01:05])")


class ChatResponse(BaseModel):
    """Response body from the AI tutor chat endpoint."""
    answer: str = Field(..., description="The AI-generated answer")
    timestamps: List[TimestampReference] = Field(default_factory=list, description="Relevant timestamps from the lecture")


# ==========================================
# 4. QUIZ SCHEMAS
# ==========================================

class QuizQuestion(BaseModel):
    """One multiple-choice question generated from a lecture."""
    id: str
    question: str = Field(..., min_length=1)
    options: List[str] = Field(..., description="Exactly four answer options")
    answerIndex: int = Field(..., description="Index of the correct option in `options`")
    explanation: str = ""
    timestamp: Optional[float] = Field(None, description="Second in the lecture where the answer is explained")


class Quiz(BaseModel):
    """A generated quiz for a lecture (cached as {lecture_id}_quiz.json)."""
    lectureId: str
    questions: List[QuizQuestion]
    generatedAt: str


class QuizRequest(BaseModel):
    num_questions: int = Field(5, ge=1, le=15)

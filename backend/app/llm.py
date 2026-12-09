"""
llm.py

Shared Groq client helpers. Tries each model in AVAILABLE_MODELS in order and
moves on only when a model is missing/decommissioned, so a Groq model
retirement doesn't take the app down.
"""

import os
from typing import Optional

from groq import Groq

from app.config import GROQ_API_KEY

AVAILABLE_MODELS = [
    os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"),
    "openai/gpt-oss-20b",
    "llama-3.3-70b-versatile",
]


class LLMNotConfigured(RuntimeError):
    pass


def get_client() -> Groq:
    if not GROQ_API_KEY:
        raise LLMNotConfigured("GROQ_API_KEY is not set on the server.")
    return Groq(api_key=GROQ_API_KEY)


def _is_model_missing(err: Exception) -> bool:
    s = str(err).lower()
    return any(k in s for k in ("model_not_found", "does not exist", "decommissioned", "404"))


def call_groq_chat(
    messages: list,
    temperature: float = 0.3,
    response_format: Optional[dict] = None,
    client: Optional[Groq] = None,
):
    client = client or get_client()
    last_err: Optional[Exception] = None
    for model in dict.fromkeys(AVAILABLE_MODELS):  # dedupe, keep order
        try:
            kwargs = {"model": model, "messages": messages, "temperature": temperature}
            if response_format:
                kwargs["response_format"] = response_format
            return client.chat.completions.create(**kwargs)
        except Exception as e:  # noqa: BLE001 - we re-raise below
            last_err = e
            if _is_model_missing(e):
                print(f"[WARN] Groq model '{model}' unavailable, trying next fallback...")
                continue
            raise
    raise last_err or RuntimeError("No Groq model available")

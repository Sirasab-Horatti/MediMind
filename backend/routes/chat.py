"""
MediMind backend - AI assistant (chat) routes.

    POST /chat/message  - conversational interaction with the assistant
    POST /chat/report-question - CONTROLLED report Q&A (6.0, unchanged)

The assistant is transparent about what it is: a rule-based interaction
agent backed by the NLP symptom extractor and the trained ML model. It
does NOT call an external LLM - responses are generated from:

  * intent classification (greeting / help / assessment)
  * NLP symptom extraction with negation handling
  * optional full agent workflow when the user asks for an assessment

MediMind 6.5: the conversation logic now lives in
``backend/services/local_assistant.py`` so the AI gateway's deterministic
fallback executes the exact same code path as this endpoint. This module
keeps the Pydantic contracts and thin routing layer.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from backend.database.tables import User
from backend.utils.authentication import get_optional_user

router = APIRouter(prefix="/chat", tags=["AI Assistant"])


class ChatMessageRequest(BaseModel):
    # Message may be empty when start_assessment is used with collected symptoms
    message: str = Field(default="", max_length=2000)
    # Conversation context maintained by the frontend
    collected_symptoms: list[str] = Field(default_factory=list)
    start_assessment: bool = False
    # MediMind 5.0: language of `message` ('auto' = script detection);
    # non-English text is canonicalized before the existing pipeline runs
    language: str = Field(default="en", max_length=8)


class ChatMessageResponse(BaseModel):
    reply: str
    intent: str
    extracted_symptoms: list[str] = []
    collected_symptoms: list[str] = []
    negated_symptoms: list[str] = []
    suggested_symptoms: list[str] = []
    assessment: dict | None = None  # full assessment when run


@router.post("/message", response_model=ChatMessageResponse)
def send_message(
    payload: ChatMessageRequest,
    current_user: User | None = Depends(get_optional_user),
):
    """Handle one assistant conversation turn (deterministic local engine)."""
    from backend.services.local_assistant import local_chat_reply

    return local_chat_reply(
        payload.message,
        payload.collected_symptoms,
        payload.start_assessment,
        payload.language,
    )

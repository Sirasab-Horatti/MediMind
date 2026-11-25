"""
MediMind backend - profile routes.

    GET /profile   - current user's profile
    PUT /profile   - update editable profile fields
"""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.database.connection import get_db
from backend.database.tables import Prediction, Report, SymptomRecord, User
from backend.models.user import ProfileUpdate, UserOut
from backend.utils.authentication import require_user

router = APIRouter(tags=["Profile"])


@router.get("/profile", response_model=UserOut)
def get_profile(current_user: User = Depends(require_user)):
    """Return the authenticated user's profile."""
    return UserOut.model_validate(current_user)


@router.put("/profile", response_model=UserOut)
def update_profile(
    payload: ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_user),
):
    """Update editable profile fields (partial update)."""
    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.age is not None:
        current_user.age = payload.age
    if payload.gender is not None:
        current_user.gender = payload.gender

    # MediMind 5.0 voice preferences (partial update)
    if payload.preferred_language is not None:
        from nlp.language_service import SUPPORTED_LANGUAGES

        if payload.preferred_language in SUPPORTED_LANGUAGES:
            current_user.preferred_language = payload.preferred_language
    if payload.voice_enabled is not None:
        current_user.voice_enabled = payload.voice_enabled
    if payload.auto_speak is not None:
        current_user.auto_speak = payload.auto_speak
    if payload.save_voice_messages is not None:
        current_user.save_voice_messages = payload.save_voice_messages
    if payload.speech_rate is not None:
        current_user.speech_rate = payload.speech_rate

    db.commit()
    db.refresh(current_user)
    return UserOut.model_validate(current_user)


@router.get("/profile/summary")
def profile_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_user),
):
    """Counts used by the dashboard health summary (from stored data only)."""
    return {
        "member_since": current_user.created_at,
        "total_assessments": (
            db.query(Prediction).filter(Prediction.user_id == current_user.id).count()
        ),
        "total_reports": (
            db.query(Report).filter(Report.user_id == current_user.id).count()
        ),
        "total_symptom_records": (
            db.query(SymptomRecord).filter(SymptomRecord.user_id == current_user.id).count()
        ),
    }


@router.get("/profile/summary/sections")
def profile_summary_sections(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_user),
):
    """MediMind 7.0 (§19): richer health-summary sections.

    Every item comes from actual stored patient data - never fabricated
    statistics. Returned sections: recent specialized reports, recent
    assessments, latest monitoring entries, recent alerts and doctor
    reviews. Empty lists are returned honestly (not filled in).
    """
    from backend.database.tables import (
        Alert,
        MedicalReport,
        MonitoringRecord,
    )

    user_id = current_user.id

    reports = (
        db.query(MedicalReport)
        .filter(MedicalReport.user_id == user_id)
        .order_by(MedicalReport.uploaded_at.desc())
        .limit(3)
        .all()
    )
    recent_reports = [
        {
            "id": row.id,
            "report_type": row.report_type,
            "status": row.status,
            "review_status": row.review_status,
            "uploaded_at": row.uploaded_at.isoformat() if row.uploaded_at else None,
        }
        for row in reports
    ]

    predictions = (
        db.query(Prediction)
        .filter(Prediction.user_id == user_id)
        .order_by(Prediction.created_at.desc())
        .limit(3)
        .all()
    )
    recent_assessments = [
        {
            "id": row.id,
            "predicted_condition": row.predicted_condition,
            "confidence": row.confidence,
            "review_status": row.review_status,
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in predictions
    ]

    monitoring = (
        db.query(MonitoringRecord)
        .filter(MonitoringRecord.user_id == user_id)
        .order_by(MonitoringRecord.created_at.desc())
        .limit(3)
        .all()
    )
    recent_monitoring = [
        {
            "id": row.id,
            "agent_status": row.agent_status,
            "severity": row.severity,
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in monitoring
    ]

    alerts = (
        db.query(Alert)
        .filter(Alert.patient_id == user_id)
        .order_by(Alert.created_at.desc())
        .limit(3)
        .all()
    )
    recent_alerts = [
        {
            "id": row.id,
            "alert_type": row.alert_type,
            "severity": row.severity,
            "status": row.status,
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in alerts
    ]

    reviewed_reports = (
        db.query(MedicalReport)
        .filter(
            MedicalReport.user_id == user_id,
            MedicalReport.review_status == "REVIEWED",
        )
        .order_by(MedicalReport.reviewed_at.desc())
        .limit(2)
        .all()
    )
    doctor_reviews = [
        {
            "report_id": row.id,
            "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
            "review_notes_present": bool(row.review_notes),
        }
        for row in reviewed_reports
    ]

    return {
        "sections": {
            "recent_reports": recent_reports,
            "recent_assessments": recent_assessments,
            "recent_monitoring": recent_monitoring,
            "recent_alerts": recent_alerts,
            "doctor_reviews": doctor_reviews,
        },
        "note": (
            "Every item above comes from your own stored MediMind data - nothing "
            "is estimated or generated."
        ),
    }

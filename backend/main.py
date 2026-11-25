"""
MediMind backend - FastAPI application entry point.

Run (from project root):
    venv/Scripts/uvicorn backend.main:app --reload --port 8000

Route map:
    /auth/register  /auth/login  /auth/logout
    /symptoms/analyze
    /prediction/predict  /prediction/history
    /chat/message
    /reports  /reports/{id}  /reports/generate  /reports/{id}/pdf
    /profile  /profile/summary
    /voice/languages  /voice/settings  /voice/normalize  /voice/search
    /medical-reports (upload/list/detail/download/delete/compare/evidence)
    /doctor/medical-reports (review)  /chat/report-question
    /ai/health  /ai/chat  /admin/ai/health   (6.5 AI gateway)
    /knowledge/ask  /knowledge/topics  /admin/knowledge/sources (7.0)
    /clinical/patient/{id}/... /clinical/reports/{id}/... (8.0 clinical data)
    /clinical/diseases... /clinical/recommendations/assess (9.0 knowledge)
    /admin/clinical-knowledge (9.0 knowledge center)
    /clinical/differential/assess  /clinical/diseases/{id}/knowledge (9.1)
    /clinical/red-flags/rules  /clinical/report-integration/types|analyze
    /clinical/health-guidance/assess|conditions|medicines (9.2)
    /admin/medicines (create/edit/submit/review/history - doctor/admin)
    /health  /model/info  /docs
"""

from __future__ import annotations

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from agents.diagnosis_agent import DiagnosisAgent
from backend import models  # noqa: F401  (registers Pydantic schemas)
from backend.config import settings
from backend.database.connection import init_db
from backend.routes import auth, chat, prediction, profile, reports, symptoms
from backend.routes import admin as admin_routes
from backend.routes import ai as ai_routes
from backend.routes import clinical as clinical_routes
from backend.routes import clinical_intelligence as clinical_intelligence_routes
from backend.routes import clinical_knowledge as clinical_knowledge_routes
from backend.routes import health_guidance as health_guidance_routes
from backend.routes import knowledge as knowledge_routes
from backend.routes import analytics as analytics_routes
from backend.routes import doctor as doctor_routes
from backend.routes import feedback as feedback_routes
from backend.routes import medical_reports as medical_reports_routes
from backend.routes import models as model_routes
from backend.routes import monitoring as monitoring_routes
from backend.routes import timeline as timeline_routes
from backend.routes import voice as voice_routes

app = FastAPI(
    title=settings.APP_NAME,
    description=settings.APP_DESCRIPTION,
    version=settings.APP_VERSION,
)

# ------------------------------------------------------------------
# CORS - restricted to the configured frontend origins
# ------------------------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

# ------------------------------------------------------------------
# Routers
# ------------------------------------------------------------------

app.include_router(auth.router)
app.include_router(symptoms.router)
app.include_router(prediction.router)
app.include_router(chat.router)
app.include_router(reports.router)
app.include_router(profile.router)
app.include_router(admin_routes.router)
app.include_router(doctor_routes.router)
app.include_router(feedback_routes.router)
app.include_router(feedback_routes.admin_router)
app.include_router(analytics_routes.router)
app.include_router(model_routes.router)
app.include_router(timeline_routes.router)
app.include_router(monitoring_routes.router)
app.include_router(monitoring_routes.alerts_router)
app.include_router(monitoring_routes.doctor_router)
app.include_router(monitoring_routes.admin_router)
app.include_router(voice_routes.router)
app.include_router(ai_routes.router)
app.include_router(ai_routes.admin_router)
app.include_router(knowledge_routes.router)
app.include_router(knowledge_routes.admin_router)
app.include_router(clinical_routes.router)
app.include_router(clinical_routes.admin_router)
app.include_router(clinical_knowledge_routes.router)
app.include_router(clinical_knowledge_routes.admin_router)
app.include_router(clinical_intelligence_routes.router)
app.include_router(health_guidance_routes.router)
app.include_router(health_guidance_routes.admin_router)
app.include_router(medical_reports_routes.router)
app.include_router(medical_reports_routes.doctor_router)
app.include_router(medical_reports_routes.qa_router)


@app.on_event("startup")
def on_startup() -> None:
    """Create database tables, warm up the ML model, seed knowledge."""
    init_db()
    try:
        DiagnosisAgent()  # fail fast if the model artifact is missing
    except FileNotFoundError as exc:
        print(f"WARNING: {exc} Run `python ml/train.py`.")
    # MediMind 7.0: seed the curated knowledge registry + retrieval index
    try:
        from backend.database.connection import SessionLocal
        from backend.services import knowledge_bridge

        with SessionLocal() as db:
            knowledge_bridge.seed_registry(db)
            knowledge_bridge.rebuild_index(db)
    except Exception as exc:  # knowledge must never block startup
        print(f"WARNING: knowledge index unavailable: {exc}")


# ------------------------------------------------------------------
# Error handling - human-readable messages, no stack traces
# ------------------------------------------------------------------


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Return a friendly message for validation failures."""
    first = exc.errors()[0] if exc.errors() else {}
    error_type = first.get("type", "")
    if error_type.startswith("json"):
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={"detail": "Invalid JSON in request body. Please check the format."},
        )
    field = ".".join(str(loc) for loc in first.get("loc", []) if loc != "body")
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"detail": f"Invalid value for '{field}'. Please check your input."},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Catch-all so users never see raw stack traces."""
    print(f"Unhandled error on {request.method} {request.url.path}: {exc!r}")
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Something went wrong on our side. Please try again."},
    )


# ------------------------------------------------------------------
# System endpoints
# ------------------------------------------------------------------


@app.get("/", tags=["System"])
def root():
    return {
        "name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "docs": "/docs",
        "disclaimer": settings.APP_DESCRIPTION,
    }


@app.get("/health", tags=["System"])
def health():
    """Liveness probe including model and database status."""
    from backend.database.connection import engine

    model_loaded = True
    model_name = None
    try:
        agent = DiagnosisAgent()
        model_name = agent.model_name
    except Exception:
        model_loaded = False

    database_ok = True
    try:
        from sqlalchemy import text
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        database_ok = False

    return {
        "status": "ok" if (model_loaded and database_ok) else "degraded",
        "model_loaded": model_loaded,
        "model_name": model_name,
        "database": "connected" if database_ok else "unavailable",
    }


@app.get("/model/info", tags=["System"])
def model_info():
    """Real metadata about the deployed model (from the training artifact)."""
    try:
        agent = DiagnosisAgent()
    except FileNotFoundError:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"detail": "Model not trained yet. Run `python ml/train.py`."},
        )
    return {
        "model_name": agent.model_name,
        "metrics": agent.metrics,
        "classes": agent.label_encoder.classes_.tolist(),
        "disclaimer": "Metrics were computed on a held-out test set during training.",
    }

import os
import logging
from dotenv import load_dotenv

# Load environment variables from .env file at the very beginning
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes import interview, resume, auth, assessment, admin, candidate, admin_exams, notifications
from app.routes.jd_benchmark import admin_router as jd_admin_router, candidate_router as jd_candidate_router
from app.routes.project_readiness import admin_router as project_admin_router, candidate_router as project_candidate_router
from app.routes.manager import router as manager_router
from app.routes.admin_learning import router as admin_learning_router
from app.routes.departments import router as departments_router
from app.routes.agent import router as agent_router
from app.routes.academy import router as academy_router
from app.routes.admin_certifications import router as admin_certifications_router
from app.core.database import connect_db, close_db

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Create FastAPI app
app = FastAPI(
    title="AI Career Platform",
    description="Unified Platform for AI Interviews and Resume Analysis",
    version="1.0.0"
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://localhost:5176",
        "http://localhost:8000"
    ],  # React dev servers
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router)
app.include_router(interview.router)
app.include_router(resume.router)
app.include_router(resume.api_router)
app.include_router(assessment.router)
app.include_router(admin.router)
app.include_router(candidate.router)
app.include_router(admin_exams.router)
app.include_router(notifications.router)
app.include_router(jd_admin_router)
app.include_router(jd_candidate_router)
app.include_router(project_admin_router)
app.include_router(project_candidate_router)
app.include_router(manager_router)
app.include_router(admin_learning_router)
app.include_router(departments_router)
app.include_router(agent_router)
app.include_router(academy_router)
app.include_router(admin_certifications_router)


async def init_db() -> bool:
    """
    Safe database initialization. Wraps connect_db() so startup never crashes
    even if Mongo is temporarily unreachable — the app will start degraded and
    retry on next request via get_db(). Returns True on success, False on failure.
    """
    try:
        await connect_db()
        logger.info("[DB] Database initialized and indexes verified.")
        return True
    except Exception as exc:
        logger.error(f"[DB] Startup initialization failed — app will run in degraded mode: {exc}")
        return False


@app.on_event("startup")
async def startup_event():
    """Initialize database and check API keys on startup."""
    db_ok = await init_db()
    if not db_ok:
        logger.warning("[STARTUP] Running WITHOUT database — data operations will fail until DB is available.")

    gemini_api_key     = os.getenv("GEMINI_API_KEY")
    openrouter_api_key = os.getenv("OPENROUTER_API_KEY")
    jwt_secret         = os.getenv("JWT_SECRET_KEY")

    checks = [
        (bool(jwt_secret and jwt_secret != "your-secret-key"), "[AUTH]    JWT secret configured.", "[AUTH]    JWT_SECRET_KEY missing or default — authentication will fail."),
        (bool(gemini_api_key),     "[AI]      Gemini API key configured.",    "[AI]      GEMINI_API_KEY not set — answer evaluation uses fallback scoring."),
        (bool(openrouter_api_key), "[AI]      OpenRouter API key configured.", "[AI]      OPENROUTER_API_KEY not set — question generation uses fallback phrasing."),
    ]
    for ok, ok_msg, warn_msg in checks:
        if ok:
            logger.info(ok_msg)
        else:
            logger.warning(warn_msg)

    # Warm up Ollama so the first interview request doesn't cold-load the model.
    # Fires a single 1-token ping — loads the model weights into memory on startup.
    try:
        from app.services.ollama_service import health_check as ollama_health_check
        import asyncio
        result = await asyncio.wait_for(ollama_health_check(), timeout=30.0)
        if result.get("status") == "ok":
            logger.info(f"[OLLAMA]  Model warmed up: {result.get('model')} — response: {result.get('response', '').strip()}")
        else:
            logger.warning(f"[OLLAMA]  Warmup ping returned error: {result.get('error')} — first interview may be slow.")
    except Exception as exc:
        logger.warning(f"[OLLAMA]  Warmup failed ({exc}) — Ollama may not be running. Interview module will be degraded.")


@app.on_event("shutdown")
async def shutdown_event():
    """Close database connection on shutdown"""
    await close_db()


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    gemini_status = "configured" if os.getenv("GEMINI_API_KEY") else "not configured"
    return {
        "status": "ok",
        "message": "AI Career Platform is running",
        "version": "1.0.0",
        "gemini": gemini_status
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

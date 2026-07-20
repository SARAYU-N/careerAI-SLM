import os
import asyncio
import logging
from dotenv import load_dotenv

# Load environment variables from .env file at the very beginning
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.middleware import RateLimitMiddleware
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

# Ollama liveness is checked in the background on a timer rather than per-request —
# a live LLM ping on every /health call serializes badly under concurrent health-check
# traffic (observed 30s+ health check latency under 60 concurrent requests in testing).
_ollama_status: dict = {"status": "unknown", "error": None}
_OLLAMA_HEALTH_CHECK_INTERVAL = float(os.getenv("OLLAMA_HEALTH_CHECK_INTERVAL", "30"))

# Create FastAPI app
app = FastAPI(
    title="AI Career Platform",
    description="Unified Platform for AI Interviews and Resume Analysis",
    version="1.0.0"
)

# Rate limiting — Redis-backed when REDIS_URL is set (safe across workers/containers).
# Registered before CORSMiddleware so CORS ends up outermost in the stack and still
# attaches headers to 429 responses (Starlette wraps middlewares in reverse add-order).
app.add_middleware(RateLimitMiddleware, requests_per_minute=int(os.getenv("RATE_LIMIT_PER_MINUTE", "60")))

# Configure CORS — set ALLOWED_ORIGINS to a comma-separated list of prod
# frontend origins (e.g. "https://app.example.com"); defaults to local dev servers.
_default_origins = (
    "http://localhost:3000,http://localhost:5173,http://localhost:5174,"
    "http://localhost:5175,http://localhost:5176,http://localhost:8000"
)
_allowed_origins = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", _default_origins).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers.
# The resume / interview / assessment / admin features are feature-flagged:
# ENABLE_*=false means the router is never registered, so its routes 404 as if
# the feature didn't exist. All other routers (auth, candidate, ...) are always on.
app.include_router(auth.router)
if os.getenv("ENABLE_INTERVIEW", "true").lower() == "true":
    app.include_router(interview.router)
if os.getenv("ENABLE_RESUME", "true").lower() == "true":
    app.include_router(resume.router)
    app.include_router(resume.api_router)
if os.getenv("ENABLE_ASSESSMENT", "true").lower() == "true":
    app.include_router(assessment.router)
if os.getenv("ENABLE_ADMIN", "true").lower() == "true":
    app.include_router(admin.router)
    app.include_router(admin_exams.router)
app.include_router(candidate.router)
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

    # Unlike JWT_SECRET_KEY, MONGODB_URL has a legitimate default for local dev
    # (mongodb://localhost:27017), so we can't hard-fail when it's unset — but
    # that same default is an unauthenticated database, which must never be
    # what's actually running in production. Surface it loudly instead of
    # letting a missed env var silently point prod at an open local Mongo.
    mongodb_url          = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
    mongodb_url_explicit = bool(os.getenv("MONGODB_URL"))
    mongodb_has_auth     = "@" in mongodb_url
    mongodb_is_local     = "localhost" in mongodb_url or "127.0.0.1" in mongodb_url
    mongodb_looks_safe   = mongodb_url_explicit and (mongodb_has_auth or not mongodb_is_local)

    checks = [
        (bool(jwt_secret and jwt_secret != "your-secret-key"), "[AUTH]    JWT secret configured.", "[AUTH]    JWT_SECRET_KEY missing or default — authentication will fail."),
        (bool(gemini_api_key),     "[AI]      Gemini API key configured.",    "[AI]      GEMINI_API_KEY not set — answer evaluation uses fallback scoring."),
        (bool(openrouter_api_key), "[AI]      OpenRouter API key configured.", "[AI]      OPENROUTER_API_KEY not set — question generation uses fallback phrasing."),
        (mongodb_looks_safe, "[DB]      MongoDB URL is explicitly configured with credentials or a non-local host.",
         "[DB]      MONGODB_URL is unset or points to an unauthenticated local MongoDB — fine for dev, NEVER deploy to production like this."),
    ]
    for ok, ok_msg, warn_msg in checks:
        if ok:
            logger.info(ok_msg)
        else:
            logger.warning(warn_msg)

    # Warm up Ollama so the first interview request doesn't cold-load the model,
    # then keep checking it in the background on a timer (see _ollama_health_loop) —
    # /health reads the cached result instead of pinging Ollama live per request.
    try:
        from app.services.ollama_service import health_check as ollama_health_check
        result = await asyncio.wait_for(ollama_health_check(), timeout=30.0)
        if result.get("status") == "ok":
            _ollama_status["status"] = "ok"
            _ollama_status["error"] = None
            logger.info(f"[OLLAMA]  Model warmed up: {result.get('model')} — response: {result.get('response', '').strip()}")
        else:
            _ollama_status["status"] = "error"
            _ollama_status["error"] = result.get("error")
            logger.warning(f"[OLLAMA]  Warmup ping returned error: {result.get('error')} — first interview may be slow.")
    except Exception as exc:
        _ollama_status["status"] = "error"
        _ollama_status["error"] = str(exc)
        logger.warning(f"[OLLAMA]  Warmup failed ({exc}) — Ollama may not be running. Interview module will be degraded.")

    asyncio.create_task(_ollama_health_loop())


async def _ollama_health_loop():
    """Background loop: refresh the cached Ollama status every N seconds instead
    of pinging Ollama live on every /health request."""
    from app.services.ollama_service import health_check as ollama_health_check
    while True:
        try:
            result = await asyncio.wait_for(ollama_health_check(), timeout=10.0)
            if result.get("status") == "ok":
                _ollama_status["status"] = "ok"
                _ollama_status["error"] = None
            else:
                _ollama_status["status"] = "error"
                _ollama_status["error"] = result.get("error")
        except Exception as exc:
            _ollama_status["status"] = "error"
            _ollama_status["error"] = str(exc)
        await asyncio.sleep(_OLLAMA_HEALTH_CHECK_INTERVAL)


@app.on_event("shutdown")
async def shutdown_event():
    """Close database connection on shutdown"""
    await close_db()


@app.get("/health")
async def health_check():
    """Liveness/readiness check — verifies the app can actually reach its dependencies,
    not just that the process is up. Used by container orchestrators/load balancers."""
    gemini_status = "configured" if os.getenv("GEMINI_API_KEY") else "not configured"

    db_status = "ok"
    try:
        from app.core.database import get_db
        await asyncio.wait_for(get_db().command("ping"), timeout=3.0)
    except Exception as exc:
        db_status = f"error: {exc}"

    ollama_status = (
        "ok" if _ollama_status["status"] == "ok"
        else f"error: {_ollama_status['error']}" if _ollama_status["status"] == "error"
        else "unknown (not yet checked)"
    )

    overall_ok = db_status == "ok"  # Ollama being down degrades interview features but not the whole API
    return {
        "status": "ok" if overall_ok else "degraded",
        "message": "AI Career Platform is running",
        "version": "1.0.0",
        "gemini": gemini_status,
        "mongodb": db_status,
        "ollama": ollama_status,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

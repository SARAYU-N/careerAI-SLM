from motor.motor_asyncio import AsyncIOMotorClient
from typing import Optional
import os
import logging
from dotenv import load_dotenv

logger = logging.getLogger(__name__)


load_dotenv()

MONGODB_URL = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
DB_NAME = os.getenv("MONGODB_DB_NAME", "ai_career_platform")

# Global instances
client: Optional[AsyncIOMotorClient] = None
db = None


# ==================== CONNECT ====================

async def connect_db():
    """Connect to MongoDB"""
    global client, db

    try:
        # Initialize client with a 5-second timeout
        client = AsyncIOMotorClient(MONGODB_URL, serverSelectionTimeoutMS=5000)
        
        # Verify connection immediately with a ping
        await client.admin.command('ping')
        
        db = client[DB_NAME]

        # Create indexes for better query performance
        
        # Users collection
        users_collection = db["users"]
        await users_collection.create_index("email", unique=True)
        
        # Resumes collection
        resumes_collection = db["resumes"]
        await resumes_collection.create_index("user_id")
        await resumes_collection.create_index("uploaded_at")
        await resumes_collection.create_index([("user_id", 1), ("uploaded_at", -1)])
        
        # Job descriptions collection
        jd_collection = db["job_descriptions"]
        await jd_collection.create_index("user_id")
        await jd_collection.create_index("created_at")
        await jd_collection.create_index([("user_id", 1), ("created_at", -1)])
        
        # Analysis results collection
        analysis_collection = db["analysis_results"]
        await analysis_collection.create_index("user_id")
        await analysis_collection.create_index("resume_id")
        await analysis_collection.create_index("jd_id")
        await analysis_collection.create_index("analyzed_at")
        await analysis_collection.create_index([("user_id", 1), ("analyzed_at", -1)])
        await analysis_collection.create_index([("resume_id", 1), ("jd_id", 1)])
        
        # Interview sessions collection
        interview_collection = db["interview_sessions"]
        await interview_collection.create_index("session_id", unique=True)
        await interview_collection.create_index("user_id")
        await interview_collection.create_index("resume_id")
        await interview_collection.create_index("status")
        await interview_collection.create_index("created_at")
        await interview_collection.create_index([("user_id", 1), ("created_at", -1)])

        # Learning paths collection — NOT unique on user_id:
        # StorageService stores personal paths (with user_id),
        # LearningPathService stores org paths (created_by, no user_id).
        # A unique index on user_id would collide on the second org path insert (both null).
        learning_paths_collection = db["learning_paths"]
        # Drop the old incorrect unique index if it exists (safe: no-op on fresh DB)
        try:
            await learning_paths_collection.drop_index("user_id_1")
        except Exception:
            pass
        await learning_paths_collection.create_index("user_id", sparse=True)
        await learning_paths_collection.create_index("created_by")
        await learning_paths_collection.create_index("is_active")
        await learning_paths_collection.create_index([("is_active", 1), ("created_at", -1)])

        # Course assignments (LearningService — admin-to-user course assignments)
        ca_col = db["course_assignments"]
        await ca_col.create_index("user_id")
        await ca_col.create_index("assigned_by")
        await ca_col.create_index("status")
        await ca_col.create_index("deadline")
        await ca_col.create_index([("user_id", 1), ("status", 1)])
        await ca_col.create_index([("user_id", 1), ("assigned_at", -1)])
        await ca_col.create_index([("title", 1), ("user_id", 1)])

        # Path assignments (LearningPathService — org learning path assignments)
        pa_col = db["path_assignments"]
        await pa_col.create_index("user_id")
        await pa_col.create_index("path_id")
        await pa_col.create_index("status")
        await pa_col.create_index("deadline")
        await pa_col.create_index([("user_id", 1), ("path_id", 1)])
        await pa_col.create_index([("user_id", 1), ("status", 1)])

        # ── Enterprise collections ──────────────────────────────────
        # Projects (admin uploads project requirements)
        projects_col = db["projects"]
        await projects_col.create_index("admin_id")
        await projects_col.create_index("created_at")
        await projects_col.create_index([("admin_id", 1), ("created_at", -1)])

        # Project requirements (project readiness feature)
        pr_col = db["project_requirements"]
        await pr_col.create_index("admin_id")
        await pr_col.create_index("status")
        await pr_col.create_index("created_at")
        await pr_col.create_index([("status", 1), ("created_at", -1)])

        # Employee skill profiles (computed aggregates per user)
        esp_col = db["employee_skill_profiles"]
        await esp_col.create_index("user_id", unique=True)
        await esp_col.create_index("last_updated")

        # Talent match cache (precomputed match results per project)
        match_cache_col = db["talent_match_cache"]
        await match_cache_col.create_index("project_id", unique=True)
        await match_cache_col.create_index("matched_at")

        # ── Intelligence & automation collections ───────────────────
        # Exam assignments (supports alert queries and N+1 batch fetches)
        exam_asgn_col = db["exam_assignments"]
        await exam_asgn_col.create_index("user_id")
        await exam_asgn_col.create_index("exam_id")
        await exam_asgn_col.create_index("status")
        await exam_asgn_col.create_index("submitted_at")
        await exam_asgn_col.create_index("deadline")
        await exam_asgn_col.create_index([("user_id", 1), ("status", 1)])
        await exam_asgn_col.create_index([("user_id", 1), ("submitted_at", -1)])

        # Roadmaps (supports roadmap stagnation + progress queries)
        roadmap_col = db["roadmaps"]
        await roadmap_col.create_index("user_id", unique=True)
        await roadmap_col.create_index("updated_at")

        # Notifications (supports unread count and per-user queries)
        notif_col = db["notifications"]
        await notif_col.create_index("user_id")
        await notif_col.create_index("read")
        await notif_col.create_index("created_at")
        await notif_col.create_index([("user_id", 1), ("read", 1)])
        await notif_col.create_index([("user_id", 1), ("created_at", -1)])

        # Readiness history (supports readiness cache + org summary)
        rh_col = db["readiness_history"]
        await rh_col.create_index("user_id", unique=True)
        await rh_col.create_index("computed_at")

        # Company exams (supports active exam listing)
        exam_col = db["company_exams"]
        await exam_col.create_index("active")
        await exam_col.create_index("created_at")
        await exam_col.create_index([("active", 1), ("created_at", -1)])

        # Audit logs (supports filtered audit trail queries)
        audit_col = db["audit_logs"]
        await audit_col.create_index("timestamp")
        await audit_col.create_index("admin_id")
        await audit_col.create_index("action")
        await audit_col.create_index("severity")
        await audit_col.create_index([("timestamp", -1)])
        await audit_col.create_index([("admin_id", 1), ("timestamp", -1)])

        # Users: role + status indexes for bench/candidate filtering
        await users_collection.create_index("role")
        await users_collection.create_index("status")
        await users_collection.create_index([("role", 1), ("status", 1)])
        await users_collection.create_index([("role", 1), ("is_active", 1)])

        # Academy attendance: one record per (session, user) — prevents duplicate
        # attendance rows from concurrent submissions (e.g. a double-tap on the
        # code entry, or a retried request racing the check-then-insert in
        # academy.py). Callers catch the resulting DuplicateKeyError.
        att_col = db["academy_attendance"]
        await att_col.create_index([("session_id", 1), ("user_id", 1)], unique=True)

        # Users: manager hierarchy indexes (sparse — not all users will have these)
        await users_collection.create_index("department_id", sparse=True)
        await users_collection.create_index("manager_id", sparse=True)
        await users_collection.create_index("employee_id", unique=True, sparse=True)
        await users_collection.create_index([("department_id", 1), ("role", 1)])
        await users_collection.create_index([("manager_id", 1), ("is_active", 1)])

        # Departments collection
        dept_col = db["departments"]
        await dept_col.create_index("name", unique=True)
        await dept_col.create_index("is_active")
        await dept_col.create_index("created_at")

        # ── Assessment MongoDB collections (replaces SQLite) ─────────
        # Learner profiles (replaces SQLite learner_profiles table)
        alp_col = db["assessment_learner_profiles"]
        await alp_col.create_index("learner_id", unique=True)
        await alp_col.create_index("updated_at")

        # Completed adaptive assessment sessions (replaces SQLite assessment_sessions)
        aas_col = db["adaptive_assessment_sessions"]
        await aas_col.create_index("session_id", unique=True)
        await aas_col.create_index("learner_id")
        await aas_col.create_index("completed_at")
        await aas_col.create_index([("learner_id", 1), ("completed_at", -1)])

        # Active (in-progress) assessment sessions — short-lived, no TTL index needed
        # (app-level 4-hour expiry enforced in assessment.py _load_session)
        act_ses_col = db["active_assessment_sessions"]
        await act_ses_col.create_index("session_id", unique=True)
        await act_ses_col.create_index("created_at")

        # Question bank (replaces SQLite question_bank table)
        qb_col = db["assessment_question_bank"]
        await qb_col.create_index("question_id", unique=True)
        await qb_col.create_index("status")
        await qb_col.create_index("created_by_learner_id")
        await qb_col.create_index([("status", 1), ("created_at", -1)])
        # ────────────────────────────────────────────────────────────

        # ── Agent conversation sessions ──────────────────────────────
        agent_sessions_col = db["agent_sessions"]
        await agent_sessions_col.create_index("session_id", unique=True)
        await agent_sessions_col.create_index("user_id")
        await agent_sessions_col.create_index("updated_at")
        await agent_sessions_col.create_index([("user_id", 1), ("updated_at", -1)])
        # ────────────────────────────────────────────────────────────

        # ── Certification requests (admin-created) ───────────────────
        cert_req_col = db["certification_requests"]
        await cert_req_col.create_index("is_active")
        await cert_req_col.create_index("created_at")
        await cert_req_col.create_index([("is_active", 1), ("created_at", -1)])
        await cert_req_col.create_index("target_departments")

        cert_col = db["certificates"]
        await cert_col.create_index("request_id", sparse=True)
        await cert_col.create_index([("request_id", 1), ("user_id", 1)])
        # ────────────────────────────────────────────────────────────

        # Login brute-force tracking — auto-expire a day after the last failed
        # attempt so the collection doesn't grow unbounded with old counters.
        login_attempts_col = db["login_attempts"]
        await login_attempts_col.create_index("email", unique=True)
        await login_attempts_col.create_index("first_failed_at", expireAfterSeconds=86400)

        logger.info("[SUCCESS] Connected to MongoDB")
        logger.info("[SUCCESS] Database indexes created")

    except Exception as e:
        logger.error(f"[ERROR] Failed to connect to MongoDB: {e}")
        logger.warning("[WARNING] The application will run but data persistence features will fail.")
        # We don't raise the error here to allow the app to at least start
        # but db will remain None, which get_db() will handle.



# ==================== CLOSE ====================

async def close_db():
    """Close MongoDB connection"""
    global client

    if client:
        client.close()
        print("[SUCCESS] MongoDB connection closed")


# ==================== GET DB ====================

def get_db():
    """Get database instance safely"""
    if db is None:
        raise RuntimeError("Database not initialized. Call connect_db() first.")
    return db
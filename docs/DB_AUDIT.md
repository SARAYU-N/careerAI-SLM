# CareerAI-SLM — Database Audit

**Date:** 2026-05-30

---

## Connection Configuration

| Property | Value | Source |
|---|---|---|
| MongoDB URL | `MONGODB_URL` env var | `.env` |
| Database Name | `MONGODB_DB_NAME` env var | Default: `ai_career_platform` |
| Client | `motor.motor_asyncio.AsyncIOMotorClient` | `core/database.py` |
| Timeout | 5000ms (server selection) | `core/database.py:28` |
| Startup | `connect_db()` called in `@app.on_event("startup")` | `main.py:77` |
| Failure Mode | Graceful degradation — app starts in degraded mode | `core/database.py:176` |

---

## Startup Initialization

**File:** `backend/app/main.py`

```python
@app.on_event("startup")
async def startup_event():
    db_ok = await init_db()   # wraps connect_db() with error isolation
    if not db_ok:
        logger.warning("Running WITHOUT database")
    # API key checks follow
```

`init_db()` calls `connect_db()` which:
1. Creates `AsyncIOMotorClient`
2. Pings admin to verify connectivity
3. Creates all collection indexes
4. Logs `[SUCCESS]` or `[ERROR]`

**Assessment:** Startup initialization is correct. A failed DB connection does NOT crash the app — it logs a warning and runs degraded. This is intentional.

---

## Collection Inventory

### Core Platform Collections

| Collection | Purpose | Index Keys |
|---|---|---|
| `users` | All accounts (candidate/manager/admin) | `email` (unique), `role`, `status`, compound role/status |
| `resumes` | Uploaded resume files + metadata | `user_id`, `uploaded_at`, compound |
| `job_descriptions` | JD text for matching | `user_id`, `created_at`, compound |
| `analysis_results` | Resume-JD analysis scores | `user_id`, `resume_id`, `jd_id`, `analyzed_at` |
| `interview_sessions` | Interview transcripts + reports | `session_id` (unique), `user_id`, `status`, `created_at` |
| `notifications` | All in-app notifications | `user_id`, `read`, `created_at`, compound `(user_id, read)` |
| `readiness_history` | Rolling readiness scores per user | `user_id` (unique), `computed_at` |

### Learning Collections

| Collection | Purpose | Index Keys |
|---|---|---|
| `learning_paths` | Org-level learning path catalog | `user_id` (sparse), `created_by`, `is_active` |
| `course_assignments` | Admin-to-user course assignments | `user_id`, `assigned_by`, `status`, `deadline`, compound |
| `path_assignments` | Org learning path assignments | `user_id`, `path_id`, `status`, compound |
| `roadmaps` | Personal user roadmaps | `user_id` (unique), `updated_at` |

### Assessment Collections

| Collection | Purpose | Index Keys |
|---|---|---|
| `company_exams` | Admin-created exam definitions | `active`, `created_at`, compound |
| `exam_assignments` | Per-user exam assignments | `user_id`, `exam_id`, `status`, `submitted_at`, compound |
| `adaptive_assessment_sessions` | Completed adaptive assessment sessions | `session_id` (unique), `learner_id`, `completed_at`, compound |
| `active_assessment_sessions` | In-progress session state (4h TTL) | `session_id` (unique), `created_at` |
| `assessment_learner_profiles` | Per-learner adaptive assessment profiles | `learner_id` (unique), `updated_at` |
| `assessment_question_bank` | AI-generated question drafts + approved | `question_id` (unique), `status`, compound |

### Enterprise Collections

| Collection | Purpose | Index Keys |
|---|---|---|
| `projects` | Admin project definitions | `admin_id`, `created_at`, compound |
| `employee_skill_profiles` | Computed skill aggregates | `user_id` (unique), `last_updated` |
| `talent_match_cache` | Pre-computed project match results | `project_id` (unique), `matched_at` |
| `job_benchmarks` | JD benchmarks for candidate comparison | None (small collection) |
| `audit_logs` | Admin action audit trail | `timestamp`, `admin_id`, `action`, `severity` |
| `admin_assignments` | Legacy admin task assignments | `user_id` |

### AI Collections

| Collection | Purpose |
|---|---|
| `ai_cache` | LLM response cache (1h TTL, hash-keyed) |
| `llm_usage` | Per-call token/cost tracking |

---

## Collection Name Verification

All code references verified against `database.py` index creation:

| Code Reference | Collection Name | Status |
|---|---|---|
| `db["users"]` | `users` | ✅ Match |
| `db["resumes"]` | `resumes` | ✅ Match |
| `db["notifications"]` | `notifications` | ✅ Match |
| `db["interview_sessions"]` | `interview_sessions` | ✅ Match |
| `db["analysis_results"]` | `analysis_results` | ✅ Match |
| `db["exam_assignments"]` | `exam_assignments` | ✅ Match |
| `db["company_exams"]` | `company_exams` | ✅ Match |
| `db["adaptive_assessment_sessions"]` | `adaptive_assessment_sessions` | ✅ Match (new) |
| `db["assessment_learner_profiles"]` | `assessment_learner_profiles` | ✅ Match (new) |
| `db["course_assignments"]` | `course_assignments` | ✅ Match |
| `db["readiness_history"]` | `readiness_history` | ✅ Match |
| `db["audit_logs"]` | `audit_logs` | ✅ Match |

---

## Environment Variable Audit

| Variable | Required | Used In | Default |
|---|---|---|---|
| `MONGODB_URL` | Yes | database.py | `mongodb://localhost:27017` |
| `MONGODB_DB_NAME` | Yes | database.py | `ai_career_platform` |
| `JWT_SECRET_KEY` | Yes | security.py | None (raises at import) |
| `GEMINI_API_KEY` | Recommended | ai_gateway.py | None (degrades to fallback) |
| `GEMINI_MODEL` | Optional | ai_gateway.py | `gemini-1.5-flash` |
| `OPENROUTER_API_KEY` | Optional | gemini_service.py | None (skips OR fallback) |

---

## Data Loading Verification

All dashboard data is loaded from the correct collections:

- **Admin stats**: `admin_service.py` queries `users`, `resumes`, `interview_sessions`, `exam_assignments`, `company_exams` — all correct
- **Candidate dashboard**: `candidate_service.py` + direct route queries — correct collections
- **Manager dashboard**: `manager.py` queries `users`, `readiness_history`, `analysis_results` — correct
- **Readiness Engine**: reads from 6 collections in parallel via `asyncio.gather()` — correct

---

## Issues Found

**None.** Database initialization, collection names, and environment variable usage are all correct.

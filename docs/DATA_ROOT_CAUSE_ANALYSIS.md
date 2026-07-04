# CareerAI-SLM — Data Root Cause Analysis

**Date:** 2026-05-31  
**Investigation Type:** Read-only — no files modified  
**Status:** Root cause confirmed

---

## Executive Summary

User profiles load correctly but show no analysis history, no interview history, and no exam history. **This is not a code bug.** The data genuinely does not exist for the current user accounts. The collections that held historical data were cleared when user accounts were deleted and recreated on 2026-05-30 at 18:24 UTC.

---

## Phase 1 — MongoDB Configuration

| Property | Value |
|---|---|
| `MONGODB_URL` | `mongodb://localhost:27017` (`.env` matches `database.py`) |
| `MONGODB_DB_NAME` | `ai_career_platform` (`.env` matches `database.py`) |
| Databases on server | `['admin', 'ai_career_platform', 'config', 'local']` |
| Database at runtime | `ai_career_platform` — confirmed single database, no shadow DB |
| `.env` vs `database.py` | ✅ Identical — no configuration mismatch |

**Startup path:**  
`main.py:startup_event()` → `init_db()` → `connect_db()` in `database.py` → reads env vars → connects to `ai_career_platform` on localhost. No issue here.

---

## Phase 2 — Current Collection State

### Live counts vs yesterday's counts

| Collection | Yesterday (2026-05-30) | Today (2026-05-31) | Change |
|---|---|---|---|
| `users` | 7 | **6** | -1 account |
| `resumes` | 11 | **7** | 4 new resumes, 11 old gone |
| `analysis_results` | **4** | **0** | ❌ DELETED |
| `interview_sessions` | **2** | **0** | ❌ DELETED |
| `exam_assignments` | **16** | **0** | ❌ DELETED |
| `company_exams` | **3** | **0** | ❌ DELETED |
| `job_descriptions` | **4** | **0** | ❌ DELETED |
| `roadmaps` | **4** | **0** | ❌ DELETED |
| `readiness_history` | 4 | **4** | Preserved — but ORPHANED |
| `notifications` | 23 | **23** | Preserved — but MOSTLY ORPHANED |
| `job_benchmarks` | 4 | **4** | Preserved |
| `adaptive_assessment_sessions` | 0 | **2** | New sessions since reset |

### Sample document structure (current users)

```
users (6 docs):
  _id: ObjectId  (24-char hex, created 2026-05-30 18:24)
  email: "abhilash@example.com"
  role: "candidate"
  is_active: true
  created_at: ISODate

resumes (7 docs):
  _id: ObjectId
  user_id: string (24-char hex matching current user _id)
  original_filename: "abhilash_resume_ (1).pdf"
  file_path: "uploads/resumes/..."  (file exists on disk)
  skills: []
  uploaded_at: ISODate

readiness_history (4 docs — ORPHANED):
  user_id: "6a15222479550bf56b0e242f"  ← does NOT exist in users collection
  current_score: 48.4
  current_level: "Developing"
```

---

## Phase 3 — Admin Profile Query Trace

### API Call Chain

```
Frontend: GET /api/admin/users/{user_id}/profile
  ↓
admin.py: get_user_full_profile(user_id)
  ↓
AdminService.get_user_full_profile(user_id: str)
  ↓
  1. db.users.find_one({"_id": ObjectId(user_id)})       → returns user ✅
  2. db.resumes.find({"user_id": user_id})               → returns resumes ✅
  3. db.analysis_results.find({"user_id": user_id})      → returns [] ← EMPTY COLLECTION
  4. db.interview_sessions.find({"user_id": user_id,
       "status": "completed"})                           → returns [] ← EMPTY COLLECTION
  5. db.exam_assignments.find({"user_id": user_id})      → returns [] ← EMPTY COLLECTION
  6. db.roadmaps.find_one({"user_id": user_id})          → returns None ← EMPTY COLLECTION
  7. db.notifications.find({"user_id": user_id})         → returns [] (new user IDs have no notifications)
```

### Query simulation results for `abhilash@example.com` (id=`6a1b2b4f4faa42812e84bd2a`)

| Query | Result | Reason |
|---|---|---|
| `resumes.find(user_id="6a1b2b4f...")` | **4 docs** | ✅ Files uploaded for new account |
| `analysis_results.find(user_id="6a1b2b4f...")` | **0 docs** | ❌ Collection is empty (0 total docs) |
| `interview_sessions.find(user_id="6a1b2b4f...", status=completed)` | **0 docs** | ❌ Collection is empty |
| `exam_assignments.find(user_id="6a1b2b4f...")` | **0 docs** | ❌ Collection is empty |
| `readiness_history.find(user_id="6a1b2b4f...")` | **0 docs** | ❌ Readiness history is for OLD users |
| `notifications.find(user_id="6a1b2b4f...")` | **0 docs** | ❌ Notifications reference OLD user IDs |

**Conclusion:** The queries are syntactically and logically correct. The code works. The data simply does not exist for the current accounts.

---

## Phase 4 — Mismatch Analysis

### There is NO query bug. The problem is data absence, not query failure.

| Diagnosis | Verdict |
|---|---|
| Wrong collection name? | ❌ No — all collection names match |
| Wrong database name? | ❌ No — single DB, `.env` = `database.py` |
| Wrong user_id format? | ❌ No — user_id stored as string, queried as string — consistent |
| ObjectId vs string mismatch? | ❌ No — resumes prove string match works (4 docs found) |
| Missing field? | ❌ No — `user_id` field present in all child collections |
| Extra filter blocking results? | ❌ No — status="completed" filter on interviews is correct |
| Data exists but unreachable? | ❌ No — collections are truly empty (0 total documents) |
| **Data does not exist for new accounts?** | ✅ **YES — This is the root cause** |

### The only mismatch that exists:

`readiness_history` and `notifications` contain records referencing **OLD user IDs** (`6a1522...`, created 2026-05-26) that no longer exist in the `users` collection. These 4 readiness records and 23 notification records are orphaned data.

---

## Phase 5 — Is the Data Deleted or Hidden?

**The data is DELETED — it does not exist anywhere in the current MongoDB instance.**

### Evidence

1. `analysis_results.count_documents({})` = **0** (total, not filtered by user_id)
2. `interview_sessions.count_documents({})` = **0** (total)
3. `exam_assignments.count_documents({})` = **0** (total)
4. `company_exams.count_documents({})` = **0** (total)
5. `job_descriptions.count_documents({})` = **0** (total)
6. `roadmaps.count_documents({})` = **0** (total)

These collections are not just missing data for the current users — they contain **zero documents in total**. The data was deleted (or these collections were dropped and recreated empty).

### What still exists

| Data | Status |
|---|---|
| User accounts (6 new) | ✅ Present |
| Resume files on disk (7) | ✅ Present and confirmed via `os.path.exists()` |
| Resumes in MongoDB (7) | ✅ Present — match current user IDs |
| Readiness history (4) | ⚠ Present but orphaned — references deleted user IDs |
| Notifications (23) | ⚠ Present but orphaned — 22 of 23 reference deleted user IDs |
| job_benchmarks (4) | ✅ Present |
| adaptive_assessment_sessions (2) | ✅ Present — new sessions from new accounts |

---

## Reconstructed Timeline

```
2026-05-26 04:31  Original 5 accounts created (user IDs: 6a1522...)
                  email: shivani, anagha, haripriya, sanjit, + 1 more

2026-05-26 18:13  Resumes uploaded for original accounts (11 resumes)
2026-05-26 19:05  Admin actions performed (13 audit log entries)
2026-05-26 19:07  Resume analyses run (4 analysis_results created)
2026-05-26 19:21  Company exams created (3 exams)
2026-05-26 19:21  Exam assignments created (16 assignments)
2026-05-26 19:23  JD benchmarks created (4 benchmarks)
2026-05-26 19:30  Interview sessions conducted (2 sessions)

2026-05-27 02:05  1 additional account created (6a1651...)
2026-05-27 10:18  Second interview session completed

⛔ BETWEEN 2026-05-27 and 2026-05-30 18:24:
   - analysis_results CLEARED (0 docs)
   - interview_sessions CLEARED (0 docs)
   - exam_assignments CLEARED (0 docs)
   - company_exams CLEARED (0 docs)
   - job_descriptions CLEARED (0 docs)
   - roadmaps CLEARED (0 docs)
   - All 7 original user accounts DELETED

2026-05-30 18:24  6 new accounts created within 2 seconds (6a1b2b...)
                  emails: admin@example.com, abhilash, shivani,
                          anagha, haripriya, sanjit

2026-05-30 onward New resumes uploaded (7 resumes — match new user IDs)
                  2 adaptive assessment sessions taken
                  No analyses run yet for new accounts
                  No interviews conducted yet for new accounts
                  No exams assigned yet for new accounts

2026-05-31        Investigation requested — admin sees empty profile data
```

---

## Summary

### 1. Root Cause

**The user accounts were deleted and recreated on 2026-05-30 at 18:24 UTC.** When the old accounts were removed, all associated historical data — resume analyses (`analysis_results`), interview sessions (`interview_sessions`), exam assignments (`exam_assignments`), company exams (`company_exams`), job descriptions, and roadmaps — was also deleted (or those collections were dropped entirely). The new accounts (`6a1b2b...` IDs) were created fresh and have no historical activity data yet. Resume files were re-uploaded but no analyses, interviews, or exams have been run for the new accounts.

The queries in the backend code are **correct**. The services are **working**. The admin profile endpoint returns empty arrays because the collections are empty — not because of any code bug.

### 2. Affected Collections

| Collection | Status |
|---|---|
| `analysis_results` | ❌ Completely empty — data lost |
| `interview_sessions` | ❌ Completely empty — data lost |
| `exam_assignments` | ❌ Completely empty — data lost |
| `company_exams` | ❌ Completely empty — data lost |
| `job_descriptions` | ❌ Completely empty — data lost |
| `roadmaps` | ❌ Completely empty — data lost |
| `readiness_history` | ⚠ 4 orphaned records (old user IDs — new users can't see them) |
| `notifications` | ⚠ 23 orphaned records (old user IDs — new users can't see them) |

### 3. Is the Data Recoverable?

**No — not from the current MongoDB instance.** All 6 critical collections are completely empty (0 total documents). The historical data is not hidden, not misfiled, and not in another database — it was deleted.

Recovery is only possible if:
- A MongoDB backup exists from before 2026-05-30 18:24 (e.g., `mongodump` snapshot)
- The data was exported to another location before deletion

If no backup exists, the data must be re-generated by the users running through the platform workflows again.

### 4. Exact Fix Required

**No code fix is needed.** The platform code is correct.

To restore historical data, one of the following is required:

**Option A — Restore from backup (if available)**
```bash
mongorestore --db ai_career_platform <backup_path>
```
This would restore old user accounts and all associated data.

**Option B — Re-generate data with new accounts**
For each candidate with a resume already uploaded:
1. Admin runs: `POST /api/resume/analyze` with their uploaded resume and a JD
2. Admin creates company exams: `POST /api/admin-exams/exams`
3. Admin assigns exams: `POST /api/admin-exams/exams/{id}/assign`
4. Candidates take interviews: `POST /api/interview/start/resume`
5. Readiness will auto-compute once step 1 is complete

**Option C — Clean up orphaned data (optional, not urgent)**
The 4 `readiness_history` records and 23 `notifications` records with old user IDs can be left as-is (they don't cause errors) or deleted. This does not affect current users.

# CareerAI-SLM — Platform Health Check

**Date:** 2026-05-30  
**Sprint:** Safe Stabilization — Zero Regression Mode

---

## AUTHENTICATION

| Step | Status | Notes |
|---|---|---|
| Admin login | ✅ WORKING (after fix) | Email lookup now normalized with `.strip().lower()` |
| Manager login | ✅ WORKING (after fix) | Same login route — same fix applies |
| Employee/Candidate login | ✅ WORKING (after fix) | Same login route |
| JWT generation | ✅ WORKING | `create_access_token()` using HS256, 24h expiry |
| JWT validation | ✅ WORKING | `decode_access_token()` + `get_current_user()` dependency |
| Password hashing | ✅ WORKING | bcrypt via `hash_password()` |
| Password verification | ✅ WORKING | `verify_password()` with bcrypt |

### **BUG FOUND AND FIXED — auth.py login email normalization**

**Root Cause:**  
`POST /api/admin/users` stores email as `request.email.strip().lower()`.  
`POST /api/auth/login` was querying with `{"email": request.email}` (raw, case-sensitive).

**Fix Applied:** `auth.py:106`  
```python
# Before
user = await db["users"].find_one({"email": request.email})

# After
user = await db["users"].find_one({"email": request.email.strip().lower()})
```
This is a 1-character fix that does not change any schema, route, or auth design.

---

## RESUME ANALYSIS

| Step | Status | Notes |
|---|---|---|
| Upload (candidate) | ✅ WORKING | `POST /api/candidate/resume/upload` → StorageService |
| File storage | ✅ WORKING | `uploads/resumes/{user_id}/v{N}_{filename}` |
| Metadata in MongoDB | ✅ WORKING | `resumes` collection with `has_file: true` |
| Candidate history | ✅ WORKING | `GET /api/candidate/resume/history` |
| Resume analysis | ✅ WORKING | `POST /api/resume/analyze` → full scoring pipeline |
| Admin visibility | ✅ WORKING | `GET /api/admin/users/{id}/profile` → resume data |
| Admin download | ✅ WORKING | `GET /api/admin/users/{user_id}/resume/{resume_id}/download` → FileResponse |

---

## ASSESSMENTS

| Step | Status | Notes |
|---|---|---|
| Exam creation (admin) | ✅ WORKING | `POST /api/admin-exams/exams` → AI question gen |
| Assignment | ✅ WORKING | `POST /api/admin-exams/exams/{id}/assign` → exam_assignments |
| Notification on assign | ✅ WORKING | `notifications` collection written with `action_url: "/exams"` |
| Candidate views exam | ✅ WORKING | `GET /api/admin-exams/candidate/company-exam-assignments` |
| Exam start | ✅ WORKING | `POST /api/admin-exams/candidate/company-exams/{id}/start` |
| Exam submission | ✅ WORKING | `POST /api/admin-exams/candidate/company-exams/{id}/submit` |
| Grading | ✅ WORKING | `AdvancedGradingEngine.grade_assessment()` — fuzzy + exact match |
| Result storage | ✅ WORKING | MongoDB `adaptive_assessment_sessions` + `exam_assignments` status update |
| Completion notification | ✅ WORKING | `notifications` collection written with `action_url: "/exams"` |

---

## INTERVIEWS

| Step | Status | Notes |
|---|---|---|
| Interview creation | ✅ WORKING | `POST /api/interview/start/role` or `/start/resume` |
| Question generation | ✅ WORKING | AI Gateway → Gemini `generate_question()` |
| Answer evaluation | ✅ WORKING | `GeminiEvaluationService.evaluate_answer()` → `item.evaluation{}` |
| Score display | ✅ FIXED (prev sprint) | `normScore(item.evaluation?.total_score)` replaces broken `item.score` |
| Radar chart | ✅ WORKING | `RADAR_DATA()` reads from `item.evaluation.*` keys |
| Report generation | ✅ WORKING | `_build_final_report()` aggregates all transcript evaluations |
| PDF export | ✅ FIXED (prev sprint) | Programmatic jsPDF — no more html2canvas |

---

## LEARNING PATHS

| Step | Status | Notes |
|---|---|---|
| Admin assigns path | ✅ WORKING | `POST /api/admin-learning/assign` |
| Stored in DB | ✅ WORKING | `course_assignments` or `path_assignments` collection |
| Notification generated | ✅ WORKING | `NotificationOrchestrator.send()` with `action_url: "/progress"` |
| Candidate sees assignment | ✅ WORKING | `GET /api/candidate/learning/assignments` |
| Progress updates | ✅ WORKING | `PATCH /api/candidate/learning/assignments/{id}/progress` |
| Completion updates | ✅ WORKING | `LearningPathService.complete_path_item()` |

---

## NOTIFICATIONS

| Type | Stored | Rendered | Click Action | Target |
|---|---|---|---|---|
| exam_assigned | ✅ | ✅ | ✅ | `/exams` (action_url) |
| exam_reminder | ✅ | ✅ | ✅ | `/exams` (fallback fixed prev sprint) |
| assessment_completed | ✅ | ✅ | ✅ | `/exams` (action_url) |
| readiness_warn | ✅ | ✅ | ✅ | `/resume/upload` or `/dashboard` |
| learning_overdue | ✅ | ✅ | ✅ | `/progress` |
| interview_completed | ✅ | ✅ | ✅ | `/interview/report` (action_url) |
| roadmap_completed | ✅ | ✅ | ✅ | `/roadmap` (action_url) |
| admin_message | ✅ | ✅ | ✅ | None (no navigation) |

---

## SUMMARY

| Area | Status |
|---|---|
| Authentication | ✅ Fixed (email normalization bug) |
| Resume Analysis | ✅ Working |
| Assessments | ✅ Working (SQLite removed, MongoDB-backed) |
| Interviews | ✅ Working (report fixed prev sprint) |
| Learning Paths | ✅ Working |
| Notifications | ✅ Working (exam nav fixed prev sprint) |

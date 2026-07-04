# CareerAI-SLM — Assessment System Audit

**Date:** 2026-05-30  
**Storage:** MongoDB (SQLite removed in previous sprint)

---

## Exam Creation

**Route:** `POST /api/admin-exams/exams`  
**Flow:**
1. Admin uploads document (PDF/DOCX/PPTX) or pastes raw text
2. `AdvancedQuestionGenerator.generate_batched_questions()` → AI Gateway → Gemini
3. Questions formatted and saved to `company_exams` collection
4. Returns: `{status, exam: {id, title, topic, questions[]}}`

**Status:** ✅ WORKING  
**Risk:** Returns HTTP 500 if Gemini generates no questions (API quota exhausted, bad key).

---

## Exam Assignment

**Route:** `POST /api/admin-exams/exams/{exam_id}/assign`  
**Targeting modes:** `all`, `department`, `skills`, `users`

For each assigned user:
- Creates `exam_assignments` document: `{exam_id, user_id, status: "pending", deadline?, ...}`
- Creates `notifications` document: `{type: "exam_assigned", action_url: "/exams", ...}`

Batch deduplication: fetches all existing assignments for the exam in one query to prevent double-assignment.

**Status:** ✅ WORKING

---

## Exam Start

**Route:** `POST /api/admin-exams/candidate/company-exams/{exam_id}/start`

1. Verifies `exam_assignments` record exists for the user (403 if not assigned)
2. Fetches `company_exams` document (404 if not active)
3. Returns exam document with `questions[]` (serialized via `serialize_mongo_doc()`)

**Status:** ✅ WORKING  
**Note:** `serialize_mongo_doc()` converts `_id` → `id`. Frontend uses `activeExam.id || activeExam._id` for submit — the `|| activeExam._id` branch is dead code since `id` is always present.

---

## Exam Submission

**Route:** `POST /api/admin-exams/candidate/company-exams/{exam_id}/submit`

Flow:
1. Fetches exam questions from `company_exams`
2. `AdvancedGradingEngine.grade_assessment()` — exact match for MCQ/T-F, fuzzy ratio ≥ 0.7 for SAQ/Essay
3. Saves completed session to `adaptive_assessment_sessions` (MongoDB)
4. Awards XP: `int(score * 2.5)` → `users.$inc.xp`
5. Updates `exam_assignments` status → `completed`, `score`, `submitted_at`
6. Handles legacy `admin_assignments` for backward compat
7. Creates `assessment_completed` notification with `action_url: "/exams"`

**Status:** ✅ WORKING

---

## Result Report Contents

Submission response:
```json
{
  "status": "success",
  "score": 73.5,
  "xp_gained": 183,
  "results": {
    "performance_analytics": {
      "overall_score": 73.5,
      "points_earned": 7.35,
      "total_points": 10.0,
      "questions_correct": 7,
      "questions_total": 10,
      "time_taken_minutes": 4.2
    },
    "detailed_results": [
      {
        "question_id": "...",
        "question_text": "...",
        "user_answer": "...",
        "correct_answer": "...",
        "is_correct": true,
        "explanation": "...",
        "points_earned": 1.0
      }
    ]
  }
}
```

**Frontend renders (`ExamHub.jsx` result view):**
- `examResult.score` → total score percentage ✅
- `examResult.results.detailed_results` → per-question breakdown ✅
- Each result: `question_text`, `user_answer`, `correct_answer`, `is_correct`, `explanation` ✅

**Status:** ✅ All fields present and matched.

---

## Adaptive Assessment (Upload-based)

**Route:** `POST /api/assessment/generate/adaptive`

1. Upload document → extract text
2. `AdaptiveAssessmentEngine.create_adaptive_assessment()` → adapts difficulty to learner profile
3. Session stored: in-memory dict + `active_assessment_sessions` (MongoDB, 4h TTL)
4. Returns questions with `session_id`

**Grade route:** `POST /api/assessment/grade/adaptive`

1. Loads session from memory or MongoDB fallback
2. Grades with `AdvancedGradingEngine`
3. `DatabaseManager.save_session()` → `adaptive_assessment_sessions`
4. `DatabaseManager.save_learner_profile()` → `assessment_learner_profiles`
5. Deletes `active_assessment_sessions` record

**Status:** ✅ WORKING (MongoDB-backed since previous sprint)

---

## Storage Verification

| Data | Collection | Status |
|---|---|---|
| Exam definitions | `company_exams` | ✅ |
| Exam assignments | `exam_assignments` | ✅ |
| Adaptive sessions | `adaptive_assessment_sessions` | ✅ |
| In-progress sessions | `active_assessment_sessions` | ✅ |
| Learner profiles | `assessment_learner_profiles` | ✅ |
| Question bank (drafts) | `assessment_question_bank` | ✅ |

---

## Remaining Risks

| Risk | Severity | Notes |
|---|---|---|
| SQLite file may still exist on disk | Low | `assessment_analytics.db` — run `migrate_sqlite_to_mongo.py` to copy historical data, then delete file |
| Grading uses fuzzy string match for SAQ | Medium | Semantically correct answers phrased differently may score 0. Acceptable for MVP. |
| `active_assessment_sessions` no MongoDB TTL index | Low | App-level 4h expiry enforced in `_load_session()`. Stale docs accumulate but don't affect correctness. |

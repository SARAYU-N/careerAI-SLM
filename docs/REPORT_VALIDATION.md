# CareerAI-SLM — Report Validation

**Date:** 2026-05-30  
**Status:** ✅ All historical reports recoverable

---

## 1. Interview Reports

### Data Availability

Both interview sessions in MongoDB are `status: completed` with complete `final_report` and `transcript`.

### Required Fields — Verified Present

| Field Path | Session 1 (resume) | Session 2 (role) |
|---|---|---|
| `final_report.average_score` | 88.9 | 37.5 |
| `final_report.total_score` | 32 | 18 |
| `final_report.strengths[]` | 6 items | 6 items |
| `final_report.weaknesses[]` | 2 items | 10 items |
| `final_report.recommendations[]` | 1 item | 1 item |
| `final_report.readiness_label` | ✅ | ✅ |
| `final_report.questions_asked` | 3 | 4 |
| `transcript[*].question` | ✅ | ✅ |
| `transcript[*].answer` | ✅ | ✅ |
| `transcript[*].evaluation.total_score` | ✅ | ✅ |
| `transcript[*].evaluation.feedback` | ✅ | ✅ |
| `transcript[*].evaluation.strengths` | ✅ | ✅ |
| `transcript[*].evaluation.weaknesses` | ✅ | ✅ |
| `transcript[*].evaluation.correctness` | ✅ | ✅ |
| `transcript[*].evaluation.completeness` | ✅ | ✅ |
| `transcript[*].evaluation.technical_depth` | ✅ | ✅ |
| `transcript[*].evaluation.clarity` | ✅ | ✅ |

### Frontend Rendering Requirements (`InterviewReport.jsx`)

| Component | Data Source | Status |
|---|---|---|
| `ScoreCircle` | `report.average_score` | ✅ Present |
| Radar chart | `transcript[*].evaluation.*` | ✅ Present |
| Strengths card | `report.strengths[]` | ✅ Present |
| Weaknesses card | `report.weaknesses[]` | ✅ Present |
| Recommendations card | `report.recommendations[]` | ✅ Present |
| Q&A breakdown (per question score) | `normScore(ev.total_score)` | ✅ Present |
| Per-question feedback | `ev.feedback` | ✅ Present |
| Per-question eval dims | `ev.correctness` etc. | ✅ Present |

### PDF Generation Dependencies

- `jsPDF` — programmatic (no DOM dependency) ✅
- All data fields available for PDF content ✅
- Multi-page handled via `checkY()` + `addPage()` ✅

### Report Recovery Path

Sessions are stored in MongoDB `interview_sessions` collection, queryable by `session_id`. The current frontend loads reports from `InterviewContext` (session state). A deep-link route `GET /api/interview/report/{session_id}` exists for direct access.

---

## 2. Resume Analysis Reports

### Data Availability

4 analysis results in `analysis_results` collection, all complete.

### Required Fields — Verified Present

| Field | Status | Notes |
|---|---|---|
| `final_readiness_score` | ✅ | Range 38.59 – 53.18 |
| `matched_skills[]` | ✅ | 9–12 per doc |
| `missing_skills[]` | ✅ | 14–17 per doc |
| `critical_missing[]` | ✅ | 3–4 per doc |
| `learning_plan[]` | ✅ | One entry per missing skill |
| `score_breakdown{}` | ✅ | 4 components |
| `explanation` | ✅ | Human-readable text |

### Score Breakdown Components

All 4 analysis docs have these keys in `score_breakdown`:
- `skill_overlap_percent`
- `category_overlap_percent`
- `tfidf_similarity_percent`
- `semantic_similarity_percent`

### Frontend Rendering Requirements (`Dashboard.jsx`, `Recommendations.jsx`)

| Component | Data Source | Status |
|---|---|---|
| Score circle | `final_readiness_score` | ✅ |
| Skill breakdown chart | `score_breakdown.*` | ✅ |
| Matched skills list | `matched_skills[]` | ✅ |
| Missing skills list | `missing_skills[]` | ✅ |
| Gap classification | `critical_missing[]` | ✅ |
| Learning plan / roadmap | `learning_plan[]` | ✅ |
| Explanation text | `explanation` | ✅ |

### PDF Generation

Resume analysis reports are generated client-side (no PDF route for resume analysis — it's HTML/CSS rendered). All required fields are present for rendering.

---

## 3. Assessment Reports

### Data Availability

3 company exams with 7–10 questions each. 16 exam assignments, 2 completed (with scores).

### Question Structure — Verified Complete

Each question in `company_exams.questions[]` has:
- `question_id` ✅
- `question_text` ✅
- `question_type` ✅ (`multiple_choice`)
- `correct_answer` ✅
- `options[]` ✅
- `explanation` ✅
- `difficulty_level` ✅
- `knowledge_area` ✅

### Report Fields Required by `ExamHub.jsx`

| Field | Source | Status |
|---|---|---|
| `score` | `submit` response `score` | ✅ |
| `results.detailed_results[*].question_text` | grading engine | ✅ |
| `results.detailed_results[*].user_answer` | grading engine | ✅ |
| `results.detailed_results[*].correct_answer` | question data | ✅ |
| `results.detailed_results[*].is_correct` | grading engine | ✅ |
| `results.detailed_results[*].explanation` | question data | ✅ |
| `results.performance_analytics.overall_score` | grading engine | ✅ |
| `results.performance_analytics.questions_correct` | grading engine | ✅ |
| `results.performance_analytics.time_taken_minutes` | grading engine | ✅ |

### Recovery Path

Active exams: retrievable from `company_exams` by `_id`. Assignment status: `exam_assignments` collection. Results for completed assignments: `score` field in `exam_assignments` documents.

---

## Null Value Analysis

| Collection | Field | Null/Missing | Risk |
|---|---|---|---|
| `resumes` | `has_file` | 11/11 null | Low — `file_path` is present and files exist |
| `notifications` | `action_url` | 11/23 missing | Low — older notifications, bell still works |
| `exam_assignments` | `score` | 14/16 null | Expected — only set on submission |
| `interview_sessions` | second session `evaluation.strengths` | empty list | Expected for first question of poor answer |

---

## Verdict

All 3 report types (interview, resume analysis, assessment) can be fully rendered from existing MongoDB data. No missing required fields. No data corruption. All resume files exist on disk.

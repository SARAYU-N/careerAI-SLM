# CareerAI-SLM — AI Feature Map

**Date:** 2026-05-30  
**Current Provider:** Google Gemini 1.5 Flash (new SDK: `google.genai`)

---

## Feature Inventory

### Feature 1 — Learning Plan Generation

| Property | Value |
|---|---|
| **File** | `backend/app/services/resume/gemini_service.py` |
| **Function** | `generate_learning_plan_batch(skills: List[str])` |
| **Route** | Called from `resume/learning_roadmap.py` during analysis |
| **Current Model** | Gemini via `ai_gateway.generate_content_sync()` |
| **SDK** | `google.genai` (new, via AI Gateway) |
| **Input** | List of skill name strings |
| **Output** | `[{skill, recommendation, roadmap_steps[], estimated_time, career_impact}]` |
| **Output Format** | JSON array |
| **Fallback** | OpenRouter → static template |
| **Risk Level** | Low — static fallback covers failure |

---

### Feature 2 — JD Benchmark Skill Extraction

| Property | Value |
|---|---|
| **File** | `backend/app/routes/jd_benchmark.py` |
| **Function** | `_extract_skills(jd_text, role, user_id)` |
| **Route** | `POST /api/admin/jd-benchmarks` |
| **Current Model** | Gemini via `ai_gateway.generate_content()` (async) |
| **SDK** | `google.genai` (new, via AI Gateway) |
| **Input** | JD text (up to 3000 chars), role name |
| **Output** | `{required_skills[], nice_to_have_skills[], experience_years}` |
| **Output Format** | JSON object |
| **Fallback** | Returns empty skill arrays |
| **Risk Level** | Low — benchmark still created, empty skills is acceptable |

---

### Feature 3 — Assessment Question Generation

| Property | Value |
|---|---|
| **File** | `backend/app/services/assessment/engine.py` |
| **Function** | `AdvancedQuestionGenerator.generate_batched_questions()` |
| **Route** | Called from `POST /api/assessment/generate/adaptive` and `POST /api/admin-exams/exams` |
| **Current Model** | Gemini via `ai_gateway.generate_content_sync()` |
| **SDK** | `google.genai` (new, via AI Gateway) |
| **Input** | Document content (up to 8000 chars), distribution spec (difficulty × type × objective) |
| **Output** | `{questions: [{question_text, question_type, correct_answer, options[], hint, explanation, knowledge_area}]}` |
| **Output Format** | JSON with `response_mime_type="application/json"`, temp=0.7 |
| **Fallback** | Returns empty list — assessment generation fails |
| **Risk Level** | High — no fallback; exam creation fails completely if AI unavailable |

---

### Feature 4 — Interview Question Generation

| Property | Value |
|---|---|
| **File** | `backend/app/services/interview/llm_service.py` |
| **Function** | `GeminiService.generate_question()` |
| **Route** | Called per-answer in `POST /api/interview/answer` |
| **Current Model** | Gemini via `ai_gateway.generate_content_sync()` |
| **SDK** | `google.genai` (new, via AI Gateway) |
| **Input** | interview_type, stage, role, resume_summary, previous Q&A, topics_covered |
| **Output** | `{question, question_type, target_topic, reason}` |
| **Output Format** | JSON, temp=0.5, max_tokens=250 |
| **Fallback** | Hardcoded stage-specific question strings |
| **Risk Level** | Medium — fallback degrades interview quality but doesn't crash |

---

### Feature 5 — Interview Answer Evaluation

| Property | Value |
|---|---|
| **File** | `backend/app/services/interview/evaluation_llm_service.py` |
| **Function** | `GeminiEvaluationService.evaluate_answer()` |
| **Route** | Called per-answer in `POST /api/interview/answer` |
| **Current Model** | Gemini via `ai_gateway.generate_content_sync()` |
| **SDK** | `google.genai` (new, via AI Gateway) |
| **Input** | question, answer, interview_type, current_stage, role, resume_summary |
| **Output** | `{correctness, completeness, technical_depth, clarity, total_score, feedback, strengths, weaknesses, follow_up_needed}` |
| **Output Format** | JSON, temp=0.2, strict rubric |
| **Fallback** | Returns `None` → `GeminiService._default_evaluation()` → fixed scores `{correctness:1, total:5}` |
| **Risk Level** | High — evaluation quality is the core interview product; fallback produces meaningless scores |

---

### Feature 6 — Career Copilot

| Property | Value |
|---|---|
| **File** | `backend/app/routes/candidate.py` |
| **Function** | `get_copilot_insights()` |
| **Route** | `GET /api/candidate/copilot` |
| **Current Model** | None — currently returns algorithmic data only |
| **SDK** | N/A |
| **Input** | user_id (loads readiness + skill evolution from MongoDB) |
| **Output** | `{readiness{}, skill_evolution{}, recommendations[]}` |
| **Output Format** | JSON — no AI call in current implementation |
| **Fallback** | Always works (pure MongoDB aggregation) |
| **Risk Level** | None — no AI dependency |

> **Note:** The copilot `/chat` endpoint (`GET /api/candidate/copilot/chat`) returns a hardcoded static response. It does NOT call the AI Gateway.

---

### Feature 7 — Resume Skill Extraction (Algorithmic)

| Property | Value |
|---|---|
| **File** | `backend/app/services/resume/parser.py` |
| **Function** | `extract_resume_data()`, `extract_sections()` |
| **Current Model** | None — uses spaCy NLP + regex patterns |
| **Input** | Raw resume text |
| **Output** | `{skills[], experience[], education[], sections{}}` |
| **Fallback** | Returns empty sections |
| **Risk Level** | None — no AI call |

---

### Feature 8 — Resume Matching / Scoring (Algorithmic)

| Property | Value |
|---|---|
| **File** | `backend/app/services/resume/matching.py`, `weighted_scoring.py` |
| **Function** | `skill_overlap_score()`, `tfidf_similarity()`, `semantic_similarity()` |
| **Current Model** | `sentence-transformers` (local embedding model, no API call) |
| **Input** | Resume skills/text, JD skills/text |
| **Output** | Weighted readiness score 0–100 |
| **Fallback** | TF-IDF only if sentence-transformers unavailable |
| **Risk Level** | None — no external API dependency |

---

## AI Call Summary

| Feature | AI Required | Current Provider | Call Type |
|---|---|---|---|
| Learning plan generation | Yes | Gemini (AI Gateway) | Sync |
| JD skill extraction | Yes | Gemini (AI Gateway) | Async |
| Assessment question gen | Yes | Gemini (AI Gateway) | Sync |
| Interview question gen | Yes | Gemini (AI Gateway) | Sync |
| Interview evaluation | Yes | Gemini (AI Gateway) | Sync |
| Career copilot (chat) | No — static response | — | — |
| Resume extraction | No — spaCy/regex | — | — |
| Resume matching | No — local embeddings | — | — |

---

## Token Usage (from `llm_usage` collection)

15 recorded calls. All from JD benchmark + interview sessions.  
Total estimated cost: minimal (all gemini-1.5-flash).

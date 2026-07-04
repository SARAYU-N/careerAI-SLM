# Feature-Level AI Routing Map

This map outlines the dynamic routing rules configured in the platform's central `AIGateway` based on `task_type`.

| Feature Name | API/Code Entry Point | Gateway `task_type` | Target Provider | Rationale |
| :--- | :--- | :--- | :--- | :--- |
| **Skill Extraction** | `POST /api/jd_benchmark/analyze` | `"jd_skill_extraction"` | **Qwen** | Structured JSON entity extraction, domain-specific. |
| **JD Benchmark** | `POST /api/admin/jd-benchmarks` | `"benchmark"` (run_benchmark) | **Qwen** | Baseline benchmarking and skill vector extraction. |
| **Learning Plans** | `POST /api/resume/analyze` | `"resume_learning_plan"` | **Gemini** | Complex, multi-paragraph recommendations and estimated durations. |
| **Assessment Generation** | `POST /api/assessment/generate` | `"assessment_question_gen"` | **Gemini** | Large document context processing and complex Bloom taxonomy distribution. |
| **Interview Question Gen** | `POST /api/interview/chat` | `"interview_question_generation"` / `"interview_question"` | **Gemini** | High reasoning conversational adaptive questioning with latency sensitivity. |
| **Interview Followup** | `POST /api/interview/chat` | `"interview_followup"` | **Gemini** | Conversational flow continuation. |
| **Interview Evaluation** | `POST /api/interview/{session_id}/end` | `"interview_evaluation"` / `"INTERVIEW_EVAL"` | **Gemini** | Deep qualitative grading, reasoning-sensitive evaluation metrics. |
| **Readiness Analysis** | `POST /api/resume/analyze` | N/A (Standardized score math) | **Gemini** | Mathematical heuristic overlap + TF-IDF, no direct direct SLM mapping. |
| **Career Copilot** | `POST /api/interview/chat` | `"interview_analysis"` | **Gemini** | Context-sensitive personalization. |

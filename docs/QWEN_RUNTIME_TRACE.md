# Qwen Runtime Verification Trace Map

This document traces every logical and actual AI request path in the production flows of the careerAI-SLM platform to determine exactly how providers are selected and executed.

---

## 1. Request Path Tracing

### Path A: Resume Analysis & Learning Plan Batch
* **Trigger Endpoint**: `POST /api/resume/analyze`
* **Entry Function**: `routes/resume.py:analyze()` -> `gemini_service.py:generate_learning_plan_batch(skills)`
* **Execution & Routing Logic**:
  1. **Step 1 (Direct SLM Fast-Path)**: Immediately imports and checks `qwen_provider.is_available()`.
     * **If Ollama is online and healthy**: Calls `qwen_provider.generate_learning_plan(skills)` directly. **No AI Gateway/Gemini is used!**
  2. **Step 2 (AI Gateway Fallback)**: If Qwen is unavailable or errors, it falls back to calling `ai_gateway.generate_content_sync(...)`.
     * **If `AI_PROVIDER=qwen`**: Routes through the Gateway's Qwen path, checks `is_available()`, and calls Qwen.
     * **If Gateway Qwen fails or `AI_PROVIDER=gemini`**: Connects to `google.genai` to call Gemini.
  3. **Step 3 (OpenRouter API)**: If Gemini fails, it attempts fallback to OpenRouter (`meta-llama/llama-3.1-8b-instruct:free`).
  4. **Step 4 (Static Template)**: If all upstream paths fail, it returns static plan placeholders.

### Path B: Assessment Question Generation
* **Trigger Endpoint**: `POST /api/assessment/generate`
* **Entry Function**: `services/assessment/engine.py:generate_questions(...)`
* **Execution & Routing Logic**:
  1. Calls `ai_gateway.generate_content_sync(...)`.
  2. **If `AI_PROVIDER=qwen`**: Checks Qwen availability and calls `qwen_provider.generate_text(...)` using the local thread pool.
  3. **Fallback**: If Qwen fails or is offline, it falls back to Gemini.
  4. **Cache Usage**: Caching is **disabled** by default for new randomized assessment generation to ensure unique questions.

### Path C: Interview Evaluation
* **Trigger Endpoint**: `POST /api/interview/{session_id}/end`
* **Entry Function**: `services/interview/evaluation_llm_service.py:evaluate_session_sync(...)`
* **Execution & Routing Logic**:
  1. Calls `ai_gateway.generate_content_sync(...)`.
  2. **If `AI_PROVIDER=qwen`**: Executes local Qwen parsing; falls back to Gemini if slow or timed out.
  3. **Cache Usage**: Cache check is bypassed here.

### Path D: Interview Agent Chat Responses (Async)
* **Trigger Endpoint**: `POST /api/interview/chat`
* **Entry Function**: `services/interview/interviewer_agent.py:generate_response_async(...)`
* **Execution & Routing Logic**:
  1. Calls **async** `ai_gateway.generate_content(...)`.
  2. **Step 1 (Cache Check)**: Checks `db.ai_cache` using `prompt_hash`. **If hit, returns instantly (Gemini cached responses may be reused!).**
  3. **Step 2 (Qwen Async Routing)**: If cache misses and `AI_PROVIDER=qwen`, spawns an `asyncio.to_thread` runner to execute `qwen_provider.generate_text()`.
  4. **Step 3 (Fallback)**: If Qwen fails/offline, falls back to async Gemini client model generation.

---

## 2. Actual Routing Summary

* **Resume Analysis Direct Plans**: Always tries Qwen directly first, bypassing AIGateway settings.
* **All Other AI Features**: Check `AI_PROVIDER` first via `AIGateway`. With `AI_PROVIDER=qwen` set:
  * **Cache Hit**: Returns whatever is in the cache (which could be a historical Gemini response).
  * **Cache Miss**: Executes Qwen asynchronously/synchronously; falls back to Gemini if local Ollama times out.

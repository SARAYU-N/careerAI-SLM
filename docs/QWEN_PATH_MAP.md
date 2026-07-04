# Qwen Migration Routing Path Map

This map traces every logical path in the codebase that can now reach `qwen_provider.py` (via Direct Calls or the `AIGateway` Integration Layer).

---

## 1. Routing Path Map Table

| Source File | Function Name | Calling Type (Sync/Async) | Target/Gateway Method | Trigger Endpoint / Action | Uses AI Gateway? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `services/resume/gemini_service.py` | `generate_learning_plan_batch(skills)` | **Sync** | `qwen_provider.generate_learning_plan(skills)` | `POST /api/resume/analyze` | **Direct (Checks local availability)** |
| `services/interview/evaluation_llm_service.py` | `evaluate_session_sync(...)` | **Sync** | `ai_gateway.generate_content_sync(...)` | `POST /api/interview/{session_id}/end` | **Yes (via AI Gateway)** |
| `services/interview/llm_service.py` | `generate_question_sync(...)` | **Sync** | `ai_gateway.generate_content_sync(...)` | `POST /api/interview/start` | **Yes (via AI Gateway)** |
| `services/assessment/engine.py` | `generate_questions(...)` | **Sync** | `ai_gateway.generate_content_sync(...)` | `POST /api/assessment/generate` | **Yes (via AI Gateway)** |
| `services/interview/topic_tracker.py` | `track_topics_async(...)` | **Async** | `ai_gateway.generate_content(...)` | `POST /api/interview/chat` | **Yes (via AI Gateway)** |
| `services/interview/interviewer_agent.py` | `generate_response_async(...)` | **Async** | `ai_gateway.generate_content(...)` | `POST /api/interview/chat` | **Yes (via AI Gateway)** |
| `services/interview/followup_generator.py` | `generate_followup_async(...)` | **Async** | `ai_gateway.generate_content(...)` | `POST /api/interview/chat` | **Yes (via AI Gateway)** |
| `routes/jd_benchmark.py` | `analyze_jd_benchmark(...)` | **Async** | `ai_gateway.generate_content(...)` | `POST /api/jd_benchmark/analyze` | **Yes (via AI Gateway)** |
| `tasks/ai_tasks.py` | `process_celery_ai_task(...)` | **Async** | `ai_gateway.generate_content(...)` | Background Celery Worker Task | **Yes (via AI Gateway)** |

---

## 2. Path Details and Execution Logic

### 1. Direct Local Check (Fast-Path)
* **File**: `services/resume/gemini_service.py`
* **Behavior**: Prioritizes `qwen_provider` immediately if the model is locally available via Ollama on `localhost:11434`. This bypasses `AI_PROVIDER` configuration to offer maximum performance and local reliability.

### 2. AI Gateway Sync Path Routing
* **File**: `services/ai_gateway.py` (`generate_content_sync`)
* **Behavior**: Directs traffic to `qwen_provider` if `AI_PROVIDER=qwen` is configured. Automatically falls back to Gemini if the local Qwen instance raises a timeout/error.

### 3. AI Gateway Async Path Routing
* **File**: `services/ai_gateway.py` (`generate_content`)
* **Behavior**: Directs traffic to `qwen_provider` asynchronously using thread pools (`asyncio.to_thread`) if `AI_PROVIDER=qwen` is configured. Updates the database tracking (`llm_usage`) and caching (`ai_cache`) seamlessly.

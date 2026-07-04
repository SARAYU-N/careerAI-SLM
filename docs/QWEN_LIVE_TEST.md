# Qwen Live Verification Report

This report documents the live verification trace of Qwen model execution during a real resume analysis session.

---

## 1. Captured Diagnostic Log Trace

Below are the verbatim system logs captured during the `POST /api/resume/analyze` execution pipeline:

```text
2026-06-01 14:25:48,820 - app.services.ai.qwen_provider - INFO - QwenProvider: model=qwen3:8b base_url=http://localhost:11434
2026-06-01 14:27:52,967 - app.services.ai.qwen_provider - ERROR - QwenProvider error: HTTPConnectionPool(host='localhost', port=11434): Read timed out. (read timeout=120) (latency_ms=122098)
2026-06-01 14:27:52,968 - app.services.resume.gemini_service - WARNING - [RESUME][LEARNING_PLAN][provider=qwen] returned empty — falling back

2026-06-01 14:29:57,092 - app.services.ai.qwen_provider - ERROR - QwenProvider error: HTTPConnectionPool(host='localhost', port=11434): Read timed out. (read timeout=120) (latency_ms=122058)
2026-06-01 14:29:57,092 - app.services.ai_gateway - WARNING - AI_CALL | provider=qwen | feature=resume_learning_plan | qwen_failed=HTTPConnectionPool(host='localhost', port=11434): Read timed out. (read timeout=120) | falling_back_to_gemini=True

2026-06-01 14:29:57,093 - google_genai.models - INFO - AFC is enabled with max remote calls: 10.
2026-06-01 14:30:12,471 - google_genai.models - INFO - AFC remote call 1 is done.
2026-06-01 14:30:12,472 - app.services.ai_gateway - INFO - AI_CALL | provider=gemini | feature=resume_learning_plan | user=system | success=True | tokens=2313 | latency_ms=15379 | ts=2026-06-01T08:57:52.968457
2026-06-01 14:30:12,473 - app.services.resume.gemini_service - INFO - [RESUME][LEARNING_PLAN][provider=gemini] generated 14 plans
```

---

## 2. Execution Decisions Analysis

* **Was Qwen called?**
  * **Yes, twice**. 
  * **First attempt**: Directly via `gemini_service.py` fast path. Stalled and timed out at **122,098ms**.
  * **Second attempt**: Via `AIGateway` (since `AI_PROVIDER=qwen`). Stalled and timed out at **122,058ms**.
* **Was Gemini called?**
  * **Yes**. After the Gateway's Qwen attempt failed, it successfully fell back to the `google.genai` client, calling Gemini which completed in **15,379ms**.
* **Was OpenRouter called?**
  * **No**. The Gateway successfully returned the fallback Gemini response, so the OpenRouter step in the service fallback was never executed.
* **Was Static fallback used?**
  * **No**. The Gemini fallback succeeded, returning a fully valid 14-item custom learning plan.

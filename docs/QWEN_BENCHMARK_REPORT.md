# Qwen Benchmark Report -- CareerAI-SLM

**Generated:** 2026-05-31 12:12
**Qwen model:** `qwen3:8b`
**Gemini model:** `gemini-3-flash-preview`
**Qwen status:** Cannot reach Ollama at http://localhost:11434: HTTPConnectionPool(host='localhost', port=11434): Max retries exceeded with url: /api/tags (Caused by NewConnectionError("HTTPConnection(host='localhost', port=11434): Failed to establish a new connection: [WinError 10061] No connection could be made because the target machine actively refused it"))
**Gemini status:** OK -- model=gemini-3-flash-preview
**Samples per task:** 5

---

## Metric Definitions

| Metric | Description |
|---|---|
| **Latency (ms)** | Wall-clock response time in milliseconds |
| **JSON Valid** | Output parses as valid JSON (%) |
| **Fields** | Average fraction of required output fields present (0-1) |
| **Quality** | Heuristic content quality score (0-1): correctness, completeness, plausibility |

---

## Summary Table

| Task | Q-Lat(ms) | Q-JSON | Q-Fields | Q-Quality | G-Lat(ms) | G-JSON | G-Fields | G-Quality |
|---|---|---|---|---|---|---|---|---|
| Skill Extraction | - | - | - | - | 2445.67 | 66% | 0.67 | 0.67 |
| Learning Plan Gen | - | - | - | - | 1432.33 | 33% | 0.33 | 0.33 |
| Assessment Qs | - | - | - | - | 302.0 | 0% | 0.0 | 0.0 |

---

## Skill Extraction

| Sample | Q-Lat(ms) | Q-JSON | Q-Fields | Q-Quality | G-Lat(ms) | G-JSON | G-Fields | G-Quality |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | - | FAIL | - | - | 2531 | OK | 1.0 | 1.0 |
| 2 | - | FAIL | - | - | 2348 | OK | 1.0 | 1.0 |
| 3 | - | FAIL | - | - | 2458 | FAIL | 0.0 | 0.0 |

## Learning Plan Generation

| Sample | Q-Lat(ms) | Q-JSON | Q-Fields | Q-Quality | G-Lat(ms) | G-JSON | G-Fields | G-Quality |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | - | FAIL | - | - | 3993 | OK | 1.0 | 1.0 |
| 2 | - | FAIL | - | - | 114 | FAIL | 0.0 | 0.0 |
| 3 | - | FAIL | - | - | 190 | FAIL | 0.0 | 0.0 |

## Assessment Question Gen

| Sample | Q-Lat(ms) | Q-JSON | Q-Fields | Q-Quality | G-Lat(ms) | G-JSON | G-Fields | G-Quality |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | - | FAIL | - | - | 306 | FAIL | 0.0 | 0.0 |
| 2 | - | FAIL | - | - | 255 | FAIL | 0.0 | 0.0 |
| 3 | - | FAIL | - | - | 345 | FAIL | 0.0 | 0.0 |

---

## Final Recommendation

| Feature | Qwen Verdict | Notes |
|---|---|---|
| **Resume Skill Extraction** | N/A (not tested) | Structured JSON, deterministic -- ideal Qwen task |
| **Learning Plan Generation** | N/A (not tested) | Template fill -- Qwen handles well at low temperature |
| **Assessment Question Generation** | N/A (not tested) | Document-grounded -- higher latency acceptable |

### Interview Evaluation (NOT tested -- intentionally excluded)
Kept on Gemini. Requires nuanced qualitative judgment. Do not migrate without a fine-tuned model and a 100+ Q&A golden evaluation dataset.

### Production Migration Path
1. If Skill Extraction and Learning Plan show READY READY -- migrate those two first
2. Run 2-week A/B shadow test in production (log both Gemini and Qwen outputs, compare)
3. Migrate Assessment Questions after shadow test validates quality
4. Keep Interview flows on Gemini until a specialised evaluator model is validated

---

## Environment
```
QWEN_MODEL         = qwen3:8b
OLLAMA_BASE_URL    = http://localhost:11434
GEMINI_MODEL       = gemini-3-flash-preview
AI_PROVIDER        = gemini (production -- unchanged)
```

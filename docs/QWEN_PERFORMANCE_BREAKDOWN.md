# Qwen Resume Analysis Performance Breakdown

This breakdown identifies the exact performance cost of each stage during a resume analysis pipeline under local Qwen inference.

---

## 1. Timing Breakdown

During a standard execution, here is where time is spent:

| Pipeline Stage | Processing Detail | Latency | Percentage of Total |
| :--- | :--- | :--- | :--- |
| **1. File Saving & Parsing** | SpaCy, regex parsing of text, file I/O | ~1,200ms | <0.5% |
| **2. Skill Matching & math** | TF-IDF similarity, weighted math | ~500ms | <0.2% |
| **3. Qwen Direct Generation** | First Qwen learning plan call (Fast Path) | **122,098ms (TIMEOUT)** | **47.1%** |
| **4. Gateway Qwen Generation** | Gateway Qwen learning plan call (AI_PROVIDER=qwen) | **122,058ms (TIMEOUT)** | **47.1%** |
| **5. Gemini Fallback** | Remote Gemini token generation | **15,379ms** | **5.3%** |
| **6. Storage & Profile Save** | MongoDB write & profile updates | ~400ms | <0.2% |
| **Total Analysis Time** | End-to-end execution | **~261.6 seconds (4.35 minutes)** | **100%** |

---

## 2. Delay Diagnosis

### Why does Resume Analysis take 2 to 3 minutes?
The massive 4-minute delay is caused by **Double Timeout Stalling**:
1. **The Fast-Path Loophole**: In `gemini_service.py`, the direct local path checks if Qwen is available and tries to call it directly. Because your CPU-only environment handles large plan generation slowly, this call times out after **120 seconds**.
2. **The Gateway Duplicate**: After that fails, the service falls back to `AIGateway`. But because we enabled `AI_PROVIDER=qwen` in the `.env` file, the gateway tries to route the request through Qwen **again**, incurring **another 120-second timeout**!
3. **The Solution**: Only after both 120-second timeouts fail does the gateway fall back to Gemini, which returns the result in 15 seconds.

# Qwen Routing Architecture (Before Modification)

This document traces the routing flows for key AI features in the system before standardizing on the single-attempt AIGateway architecture.

## 1. Resume Analysis Flow
```
POST /api/resume/analyze
  │
  ▼
gemini_service.py:generate_learning_plan_batch()
  │
  ├─► Try Local Qwen Direct Path (First Attempt)
  │     │
  │     └─► [Ollama/Qwen Timeout: 120s] (Failure)
  │
  ▼ (Service level fallback)
AIGateway:generate_content_sync()
  │
  ├─► Try Qwen via Gateway Routing (Second Attempt)
  │     │
  │     └─► [Ollama/Qwen Timeout: 120s] (Failure)
  │
  ▼ (Gateway level fallback)
Gemini Provider (Generative AI SDK) (Success: ~15s)
```

## 2. Learning Plan Flow
Identical to **Resume Analysis** (Learning Plan Generation is the major LLM payload within the Resume Analysis pipeline):
```
Feature File
  │
  ▼
gemini_service.py
  │
  ├─► Direct local Qwen (Attempt 1)
  │
  ▼ (Service level fallback)
AIGateway
  │
  ├─► Qwen via Gateway (Attempt 2)
  │
  ▼ (Gateway level fallback)
Gemini
```

## 3. Assessment Generation Flow
Uses the central `AIGateway` directly (no double execution path):
```
POST /api/assessment/generate
  │
  ▼
assessment/engine.py
  │
  ▼
AIGateway:generate_content()
  │
  ├─► Qwen via Gateway (Attempt 1, if AI_PROVIDER=qwen)
  │     │
  │     └─► [Success or Failure/Timeout]
  │
  ▼ (Gateway level fallback, if Qwen failed)
Gemini Provider
```

# Resume Analysis — Complete Flow + Qwen Migration Map

**Date:** 2026-05-31  
**Sprint:** Qwen Phase 1 — Resume Analysis Migration

---

## Current Production Flow (Gemini)

```
POST /api/resume/analyze
│
├─ routes/resume.py
│    └─ analyze() handler
│         ├─ resume/parser.py         extract_resume_data()     [NO AI — spaCy/regex]
│         ├─ resume/matching.py        skill_overlap_score()     [NO AI — TF-IDF/embeddings]
│         ├─ resume/weighted_scoring.py calculate_weighted_skill_score()  [NO AI — math]
│         ├─ resume/explainability.py  generate_explanation()    [NO AI — templates]
│         ├─ resume/recommendations.py generate_recommendations() [NO AI — rules]
│         └─ resume/gemini_service.py  generate_learning_plan_batch()  ← ONLY AI CALL
│                │
│                └─ ai_gateway.generate_content_sync()
│                        │
│                        └─ Gemini 1.5 Flash (google.genai SDK)
│                               ↓
│                        OpenRouter fallback (if Gemini fails)
│                               ↓
│                        Static template fallback
│
└─ storage_service.py   store_analysis_result()     [MongoDB write]
```

---

## The Only AI Call in Resume Analysis

**File:** `backend/app/services/resume/gemini_service.py`  
**Function:** `generate_learning_plan_batch(skills: List[str])`  
**Called from:** `resume/learning_roadmap.py` → triggered by `routes/resume.py`

### Input
```python
skills = ["Kubernetes", "TensorFlow", "System Design", ...]  # missing skills list
```

### Prompt (verbatim production prompt)
```
Generate structured learning plans for the following skills:

- Kubernetes
- TensorFlow
- ...

Return strictly valid JSON as an array like:

[
  {
    "skill": "Skill Name",
    "recommendation": "Short 2 sentence career advice",
    "roadmap_steps": ["Step1", "Step2", "Step3", "Step4"],
    "estimated_time": "Realistic time estimate",
    "career_impact": "High/Medium/Low"
  }
]

Do not add explanations.
Only return JSON.
```

### Output Schema (required fields per item)
```json
{
  "skill":          "string  — required",
  "recommendation": "string  — required (2 sentences)",
  "roadmap_steps":  "[string] — required (3-4 steps)",
  "estimated_time": "string  — required",
  "career_impact":  "string  — required (High/Medium/Low)"
}
```

### Current Fallback Chain
```
1. ai_gateway.generate_content_sync()  → Gemini
2. OpenRouter (OPENROUTER_API_KEY env) → meta-llama/llama-3.1-8b-instruct:free
3. Static template                     → "Learn X basics → Build project → Advanced X"
```

---

## Qwen Migration Target Flow

```
generate_learning_plan_batch(skills)
│
├─ 1. QwenProvider.generate_learning_plan(skills)  ← NEW (local Ollama)
│       model: qwen3:8b @ http://localhost:11434
│       temperature: 0.2, max_tokens: skills*300
│       timeout: 120s
│       ↓ on failure
│
├─ 2. ai_gateway.generate_content_sync()           ← UNCHANGED (Gemini)
│       model: gemini-3-flash-preview
│       ↓ on failure
│
├─ 3. OpenRouter                                   ← UNCHANGED
│       model: meta-llama/llama-3.1-8b-instruct:free
│       ↓ on failure
│
└─ 4. Static template fallback                     ← UNCHANGED
```

---

## Files Involved in Resume Analysis

| File | AI Call? | Changed in this sprint? |
|---|---|---|
| `routes/resume.py` | No | No |
| `services/resume/parser.py` | No | No |
| `services/resume/matching.py` | No | No |
| `services/resume/weighted_scoring.py` | No | No |
| `services/resume/explainability.py` | No | No |
| `services/resume/recommendations.py` | No | No |
| `services/resume/learning_roadmap.py` | No | No |
| **`services/resume/gemini_service.py`** | **Yes** | **Yes — Phase 4** |
| **`services/ai_gateway.py`** | **Yes** | **Yes — Phase 3** |
| **`services/ai/qwen_provider.py`** | **Yes** | **Yes — Phase 2** |
| `services/storage_service.py` | No | No |
| `core/database.py` | No | No |

---

## MongoDB Write (Unchanged)

`storage_service.store_analysis_result()` writes to `analysis_results` collection.

The learning_plan field within the analysis result document:
```json
{
  "learning_plan": [
    {
      "skill": "Kubernetes",
      "recommendation": "...",
      "roadmap_steps": [...],
      "estimated_time": "4-6 weeks",
      "career_impact": "High"
    }
  ]
}
```

**This schema is unchanged regardless of provider.** Qwen must return the same JSON structure.

---

## Activation

```bash
# Activate Qwen for resume analysis:
AI_PROVIDER=qwen   # in .env or environment

# Keep Gemini (default — current production):
AI_PROVIDER=gemini  # or unset
```

**Default remains Gemini. Qwen only activates when `AI_PROVIDER=qwen` is explicitly set.**

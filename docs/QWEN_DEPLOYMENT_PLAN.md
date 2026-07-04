# CareerAI-SLM — Qwen Deployment Plan

**Date:** 2026-05-30  
**Purpose:** Hardware/infrastructure requirements analysis for Qwen 3 integration  
**Status:** PLANNING ONLY — no installation, no download, no model loading

---

## Model Comparison: Qwen 3 8B vs Qwen 3 14B

| Property | Qwen 3 8B | Qwen 3 14B |
|---|---|---|
| **Parameters** | 8 billion | 14 billion |
| **Quantized size (Q4_K_M)** | ~5.0 GB | ~9.5 GB |
| **Quantized size (Q8)** | ~8.0 GB | ~14.5 GB |
| **Context window** | 128K tokens | 128K tokens |
| **Architecture** | Transformer (GQA) | Transformer (GQA) |
| **Best for** | JSON extraction, skill tagging, question gen | Complex reasoning, richer text, evaluation |
| **Minimum RAM (CPU)** | 16 GB | 24 GB |
| **Recommended RAM (CPU)** | 32 GB | 48 GB |
| **Minimum VRAM (GPU)** | 6 GB (Q4) | 10 GB (Q4) |
| **Recommended VRAM (GPU)** | 8 GB | 16 GB |

---

## CPU Deployment (No GPU)

### Qwen 3 8B — CPU Requirements

| Spec | Minimum | Recommended |
|---|---|---|
| RAM | 16 GB | 32 GB |
| CPU cores | 8 | 16+ |
| Storage | 10 GB | 20 GB |
| Quantization | Q4_K_M | Q5_K_M |

**Expected CPU latency:**
- Simple extraction (skills, JD): 8–15 seconds per request
- Assessment question batch (8000 char doc): 45–90 seconds
- Learning plan batch (10 skills): 20–40 seconds

**Verdict:** CPU deployment of 8B is viable for development and low-traffic production. Not suitable for real-time interview (latency too high for interactive Q&A).

### Qwen 3 14B — CPU Requirements

| Spec | Minimum | Recommended |
|---|---|---|
| RAM | 32 GB | 64 GB |
| CPU cores | 12 | 24+ |
| Storage | 18 GB | 35 GB |
| Quantization | Q4_K_M only | Q4_K_M |

**Expected CPU latency:**
- Simple extraction: 20–40 seconds
- Assessment question batch: 90–180 seconds
- Learning plan batch: 50–90 seconds

**Verdict:** CPU-only 14B is too slow for most use cases. Use only if GPU unavailable and batch processing is acceptable.

---

## GPU Deployment

### Qwen 3 8B — GPU Requirements

| Spec | Entry (RTX 3060) | Mid (RTX 4070) | High (A10G) |
|---|---|---|---|
| VRAM | 12 GB | 12 GB | 24 GB |
| Quantization | Q4_K_M | Q5_K_M | Q8 |
| Tokens/sec | ~40–60 | ~60–80 | ~100–140 |
| Simple extraction | ~2–3s | ~1–2s | ~0.5–1s |
| Question batch | ~8–15s | ~5–10s | ~3–5s |
| Learning plan batch | ~4–8s | ~3–5s | ~2–3s |

### Qwen 3 14B — GPU Requirements

| Spec | Mid (RTX 4090) | High (A100 40GB) | Cloud (A100 80GB) |
|---|---|---|---|
| VRAM | 24 GB | 40 GB | 80 GB |
| Quantization | Q4_K_M | Q8 | FP16 |
| Tokens/sec | ~30–50 | ~60–90 | ~100–150 |
| Simple extraction | ~3–5s | ~1–2s | ~0.5–1s |
| Question batch | ~12–20s | ~5–10s | ~3–6s |
| Interview evaluation | ~5–10s | ~2–4s | ~1–2s |

---

## Development Environment Recommendation

**For local development on CareerAI-SLM:**

**Minimum:**
- 16 GB RAM
- 8-core CPU
- Qwen 3 8B Q4_K_M (~5 GB)
- Use Ollama for serving

**Recommended:**
- 32 GB RAM
- RTX 3060 12GB or RTX 4060 8GB
- Qwen 3 8B Q5_K_M (higher quality, ~6 GB VRAM)
- Use Ollama with GPU offloading

**Serving tool:** Ollama (simplest), llama.cpp server, or vLLM (production)

**Current dev machine check:** CareerAI-SLM is running on localhost. Before Qwen integration, run:
```bash
# Check available RAM
python -c "import psutil; print(f'RAM: {psutil.virtual_memory().total/1e9:.1f} GB')"
# Check GPU
nvidia-smi --query-gpu=name,memory.total --format=csv,noheader
```

---

## Production Environment Recommendation

### For Group A features only (learning plans, JD extraction, question gen):

| Tier | Setup | Cost/month | Latency |
|---|---|---|---|
| **Budget** | AWS EC2 c6i.2xlarge (8 vCPU, 16 GB) + Qwen 3 8B Q4 | ~$150 | 10–30s |
| **Standard** | AWS EC2 g4dn.xlarge (4 vCPU, 16 GB, T4 GPU 16 GB) + Qwen 3 8B Q8 | ~$380 | 3–8s |
| **Recommended** | AWS EC2 g5.xlarge (4 vCPU, 16 GB, A10G 24 GB) + Qwen 3 8B full | ~$620 | 1–3s |

### For Group B+C features (interview evaluation — if migrated):

| Tier | Setup | Cost/month | Latency |
|---|---|---|---|
| **Minimum** | AWS EC2 g4dn.2xlarge (8 vCPU, 32 GB, T4 16 GB) + Qwen 3 14B Q4 | ~$760 | 8–15s |
| **Recommended** | AWS EC2 p3.2xlarge (8 vCPU, 61 GB, V100 16 GB) + Qwen 3 14B Q8 | ~$2,200 | 3–6s |

---

## Expected Latency Per Feature

### Qwen 3 8B on Recommended Hardware (g5.xlarge / A10G GPU)

| Feature | Input Size | Expected Latency | Acceptable? |
|---|---|---|---|
| Learning plan (10 skills) | ~500 tokens | 2–4s | ✅ Yes |
| JD skill extraction | ~800 tokens | 1–3s | ✅ Yes |
| Assessment question gen (batch 10) | ~2500 tokens | 8–15s | ✅ Yes (not real-time) |
| Assessment question gen (batch 20) | ~4000 tokens | 15–30s | ⚠ Acceptable |
| Interview question generation | ~600 tokens | 2–4s | ✅ Yes |
| Interview evaluation (single Q&A) | ~400 tokens | 2–4s | ✅ Yes |

### Qwen 3 8B on CPU only (dev machine, 32 GB RAM)

| Feature | Expected Latency | Acceptable for dev? |
|---|---|---|
| Learning plan (10 skills) | 20–40s | ✅ Yes (batch, offline) |
| JD skill extraction | 8–15s | ✅ Yes |
| Assessment question gen | 60–120s | ⚠ Only for testing |
| Interview question gen (real-time) | 15–30s | ❌ Too slow for live interview |
| Interview evaluation (real-time) | 15–30s | ❌ Too slow for live interview |

---

## Integration Architecture

When Qwen is deployed, the integration point is `ai_gateway.py` only:

```
Current:
  AIGateway._setup()
    → self.client = genai.Client(api_key=GEMINI_API_KEY)
    → self.model = "gemini-1.5-flash"

Future (with Qwen):
  AIGateway._setup()
    → self.provider = os.getenv("AI_PROVIDER", "gemini")
    → if provider == "gemini": self.client = genai.Client(...)
    → if provider == "qwen":   self.qwen_client = QwenProvider(OLLAMA_URL)
```

All 5 AI call sites in the codebase already route through `ai_gateway.py`. No feature code changes needed.

---

## Recommended Migration Order

```
Phase 0 (now):   Deploy Qwen to dev machine → test all Group A features offline
Phase 1 (week 1): A/B test learning plans + JD extraction vs Gemini baseline
Phase 2 (week 2): A/B test assessment question generation
Phase 3 (week 3): Move Group A to Qwen in production (Gemini as fallback)
Phase 4 (month 2): Validate Group B (copilot, roadmaps)
Phase 5 (future):  Evaluate Group C only after fine-tuning a technical evaluator model
```

---

## Recommended First Step

```bash
# 1. Install Ollama (one command)
curl -fsSL https://ollama.com/install.sh | sh

# 2. Download Qwen 3 8B (5 GB)
ollama pull qwen3:8b

# 3. Test locally
curl http://localhost:11434/api/generate \
  -d '{"model":"qwen3:8b","prompt":"Extract skills from: Python developer with React experience","stream":false}'
```

**Do not proceed until Phase 0 testing is complete on at least 20 learning plans and 5 exam question sets.**

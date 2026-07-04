"""
bench_skill_extraction.py
Standalone test — no app imports, no DB, no code changes.
Replicates QwenProvider.extract_skills() prompt + parsing logic verbatim.
Usage:  python tests/bench_skill_extraction.py
"""

import re
import json
import time
import requests

OLLAMA_URL   = "http://localhost:11434/api/generate"
TEMPERATURE  = 0.1
MAX_TOKENS   = 512
TIMEOUT_SECS = 120

MODELS = ["qwen2.5:0.5b", "qwen2.5:1.5b"]

# ── helpers copied verbatim from qwen_provider.py ────────────────────────────

def _strip_thinking(text: str) -> str:
    cleaned = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL).strip()
    return cleaned if cleaned else text

def _extract_json(text: str) -> str:
    text = text.strip()
    text = _strip_thinking(text)
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.MULTILINE)
    text = re.sub(r"\s*```$", "", text, flags=re.MULTILINE)
    text = text.strip()
    match = re.search(r"(\{.*\}|\[.*\])", text, flags=re.DOTALL)
    if match:
        return match.group(1).strip()
    return text

# ── 10 diverse JD samples ────────────────────────────────────────────────────

JDS = [
    {
        "role": "Backend Engineer",
        "jd": (
            "We are looking for a Backend Engineer with 3+ years of Python experience. "
            "Must have: FastAPI, PostgreSQL, Redis, Docker, REST API design. "
            "Nice to have: Kubernetes, GraphQL, AWS Lambda. "
            "Experience with CI/CD pipelines required."
        ),
    },
    {
        "role": "Frontend Developer",
        "jd": (
            "Seeking a Frontend Developer with strong React.js skills. "
            "Required: TypeScript, Redux, HTML5, CSS3, Jest, Webpack. "
            "Preferred: Next.js, Tailwind CSS, Storybook, Figma. "
            "Minimum 2 years experience."
        ),
    },
    {
        "role": "Data Scientist",
        "jd": (
            "Data Scientist role requiring 5 years experience. "
            "Must have: Python, scikit-learn, TensorFlow, SQL, Pandas, NumPy. "
            "Nice to have: Spark, Databricks, MLflow, dbt. "
            "Strong statistics background required."
        ),
    },
    {
        "role": "DevOps Engineer",
        "jd": (
            "DevOps Engineer needed. Required skills: Kubernetes, Terraform, "
            "AWS (EC2, S3, RDS, EKS), GitHub Actions, Prometheus, Grafana. "
            "Nice to have: Helm, Istio, ArgoCD. Minimum 4 years experience."
        ),
    },
    {
        "role": "Machine Learning Engineer",
        "jd": (
            "ML Engineer position. Required: PyTorch, Python, CUDA, model serving "
            "(TorchServe or Triton), distributed training, Docker. "
            "Preferred: Hugging Face Transformers, ONNX, quantization techniques. "
            "3+ years in production ML systems."
        ),
    },
    {
        "role": "Full Stack Developer",
        "jd": (
            "Full Stack Developer with Node.js and React. "
            "Required: Node.js, React, MongoDB, Express, REST APIs, Git. "
            "Nice to have: Vue.js, GraphQL, AWS. 2+ years experience."
        ),
    },
    {
        "role": "Data Engineer",
        "jd": (
            "Data Engineer with strong pipeline experience. "
            "Must have: Apache Spark, Airflow, Python, SQL, Snowflake, dbt. "
            "Nice to have: Kafka, Flink, Delta Lake. 3+ years required."
        ),
    },
    {
        "role": "iOS Developer",
        "jd": (
            "iOS Developer needed. Required: Swift, SwiftUI, Xcode, UIKit, Core Data, "
            "REST API integration. Preferred: Combine, RxSwift, Firebase, XCTest. "
            "2+ years iOS development."
        ),
    },
    {
        "role": "Security Engineer",
        "jd": (
            "Security Engineer with 4+ years experience. "
            "Required: penetration testing, SIEM, IAM, network security, Python scripting, "
            "vulnerability assessment. Nice to have: CISSP, SOC 2, cloud security (AWS/GCP)."
        ),
    },
    {
        "role": "Product Manager",
        "jd": (
            "Product Manager role. Required: roadmap planning, SQL, A/B testing, "
            "stakeholder management, Jira, user story writing. "
            "Nice to have: Mixpanel, Amplitude, basic Python. 3+ years PM experience."
        ),
    },
]

# ── prompt template copied verbatim from extract_skills() ────────────────────

def build_prompt(jd_text: str, role: str, max_required: int = 20, max_nice: int = 10) -> str:
    return (
        f"You are a technical recruiter parsing a job description.\n"
        f"Extract skills from the following Job Description for the role: {role}\n\n"
        f"JD Text:\n{jd_text[:3000]}\n\n"
        f"Return a JSON object with exactly these keys:\n"
        f'- "required_skills": list of must-have technical skills (strings, max {max_required})\n'
        f'- "nice_to_have_skills": list of preferred/bonus skills (strings, max {max_nice})\n'
        f'- "experience_years": minimum years of experience as an integer (0 if not mentioned)\n\n'
        f"Return ONLY the raw JSON object, no markdown, no explanation."
    )

# ── single extraction call ───────────────────────────────────────────────────

def extract_once(model: str, jd: dict) -> dict:
    prompt = build_prompt(jd["jd"], jd["role"])
    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "options": {"temperature": TEMPERATURE, "num_predict": MAX_TOKENS},
    }
    start = time.time()
    try:
        resp = requests.post(OLLAMA_URL, json=payload, timeout=TIMEOUT_SECS)
        resp.raise_for_status()
        latency_ms = int((time.time() - start) * 1000)
        data = resp.json()
        raw = _strip_thinking(data.get("response", ""))
        json_str = _extract_json(raw)
        parsed = json.loads(json_str)

        req  = parsed.get("required_skills", [])
        nice = parsed.get("nice_to_have_skills", [])
        exp  = parsed.get("experience_years", -1)
        has_all_keys = all(k in parsed for k in ("required_skills", "nice_to_have_skills", "experience_years"))
        empty = (len(req) == 0 and len(nice) == 0)

        return {
            "ok": True,
            "valid_json": True,
            "has_all_keys": has_all_keys,
            "empty": empty,
            "req_count": len(req),
            "nice_count": len(nice),
            "exp_years": exp,
            "latency_ms": latency_ms,
        }
    except requests.RequestException as e:
        return {"ok": False, "valid_json": False, "empty": True,
                "latency_ms": int((time.time() - start) * 1000), "error": str(e)}
    except (json.JSONDecodeError, ValueError) as e:
        return {"ok": False, "valid_json": False, "empty": True,
                "latency_ms": int((time.time() - start) * 1000), "error": f"JSON parse: {e}"}

# ── run suite ────────────────────────────────────────────────────────────────

def run_suite(model: str) -> list:
    print(f"\n{'='*60}")
    print(f"  MODEL: {model}")
    print(f"{'='*60}")
    results = []
    for i, jd in enumerate(JDS, 1):
        r = extract_once(model, jd)
        tag = "PASS" if r["ok"] else "FAIL"
        print(
            f"  [{i:02d}] {jd['role']:<28} {tag}  "
            f"valid={r['valid_json']}  empty={r['empty']}  "
            f"req={r.get('req_count','?'):>2}  nice={r.get('nice_count','?'):>2}  "
            f"exp={r.get('exp_years','?')}yr  {r['latency_ms']:>5}ms"
        )
        results.append(r)
    return results

# ── summary ──────────────────────────────────────────────────────────────────

def summarise(model: str, results: list) -> dict:
    n = len(results)
    successes   = sum(1 for r in results if r["ok"])
    valid_json  = sum(1 for r in results if r["valid_json"])
    all_keys    = sum(1 for r in results if r.get("has_all_keys"))
    empties     = sum(1 for r in results if r["empty"])
    latencies   = [r["latency_ms"] for r in results if r["ok"]]
    avg_lat     = int(sum(latencies) / len(latencies)) if latencies else 0
    avg_req     = (
        sum(r.get("req_count", 0) for r in results if r["ok"]) / successes
        if successes else 0
    )
    return {
        "model":           model,
        "n":               n,
        "success_rate":    f"{successes}/{n}",
        "json_valid_rate": f"{valid_json}/{n}",
        "all_keys_rate":   f"{all_keys}/{n}",
        "empty_rate":      f"{empties}/{n}",
        "avg_latency_ms":  avg_lat,
        "avg_req_skills":  round(avg_req, 1),
    }

# ── main ──────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    all_summaries = []
    for model in MODELS:
        results = run_suite(model)
        all_summaries.append(summarise(model, results))

    print(f"\n\n{'='*72}")
    print("  COMPARISON TABLE")
    print(f"{'='*72}")
    hdr = f"{'Metric':<22} {'qwen2.5:0.5b':>16} {'qwen2.5:1.5b':>16}"
    print(hdr)
    print("-" * 56)

    metrics = [
        ("Extraction success",  "success_rate"),
        ("JSON valid",          "json_valid_rate"),
        ("All keys present",    "all_keys_rate"),
        ("Empty arrays",        "empty_rate"),
        ("Avg latency (ms)",    "avg_latency_ms"),
        ("Avg required skills", "avg_req_skills"),
    ]
    s0, s1 = all_summaries[0], all_summaries[1]
    for label, key in metrics:
        v0 = str(s0[key])
        v1 = str(s1[key])
        print(f"  {label:<20} {v0:>16} {v1:>16}")

    print(f"{'='*72}\n")

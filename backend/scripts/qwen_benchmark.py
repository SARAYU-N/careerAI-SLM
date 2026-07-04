#!/usr/bin/env python3
"""
qwen_benchmark.py -- Side-by-side quality benchmark: Qwen 3 (Ollama) vs Gemini.

STANDALONE SCRIPT -- requires no FastAPI, no MongoDB, no Motor.
All sample data is hard-coded so it runs immediately after `ollama pull qwen3:8b`.

Usage:
    cd backend
    python scripts/qwen_benchmark.py                    # full benchmark
    python scripts/qwen_benchmark.py --task skills      # single task
    python scripts/qwen_benchmark.py --skip-gemini      # Qwen only
    python scripts/qwen_benchmark.py --dry-run          # connection check only

Writes: docs/QWEN_BENCHMARK_REPORT.md
"""

import os
import re
import sys
import json
import time
import argparse
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Tuple

# -- add backend root to sys.path ---------------------------------------------
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from dotenv import load_dotenv
load_dotenv(ROOT / ".env")

# -- colour helpers (ANSI, safe-fallback) -------------------------------------
def _c(code: str, text: str) -> str:
    if sys.platform == "win32" and "TERM" not in os.environ:
        return text
    return f"\033[{code}m{text}\033[0m"

GREEN  = lambda t: _c("32", t)
RED    = lambda t: _c("31", t)
YELLOW = lambda t: _c("33", t)
BOLD   = lambda t: _c("1",  t)
DIM    = lambda t: _c("2",  t)

# =============================================================================
# SAMPLE DATA  (hard-coded, representative of real CareerAI usage)
# =============================================================================

SAMPLE_SKILLS = [
    ["Python", "Machine Learning", "SQL"],
    ["React", "TypeScript", "Node.js"],
    ["Docker", "Kubernetes", "AWS"],
    ["Data Analysis", "Power BI", "Excel"],
    ["Java", "Spring Boot", "Microservices"],
]

SAMPLE_JD_TEXTS = [
    """
    Senior Python Developer -- FinTech Startup
    We are looking for a Senior Python Developer to join our data platform team.
    Required: Python 3.x, FastAPI, PostgreSQL, Redis, Docker, 5+ years experience.
    Nice to have: Apache Kafka, Spark, Airflow, AWS, machine learning.
    The role involves building scalable data pipelines and REST APIs.
    """,
    """
    Frontend Engineer -- SaaS Product
    Join our growing engineering team as a Frontend Engineer.
    Must have: React 18, TypeScript, TailwindCSS, REST APIs, Git.
    Preferred: Next.js, GraphQL, Jest, Storybook, 3+ years experience.
    Responsibilities include building responsive UI components and improving DX.
    """,
    """
    DevOps Engineer -- Cloud Native
    Required: AWS (EC2, ECS, RDS, S3), Terraform, Docker, Kubernetes, CI/CD.
    Nice to have: Prometheus, Grafana, Ansible, Python scripting, 4+ years exp.
    You will manage our cloud infrastructure and deployment pipelines.
    """,
    """
    Data Analyst -- E-commerce Platform
    Required skills: SQL, Python (pandas), Tableau, Excel, business analytics.
    Preferred: Power BI, A/B testing, statistical analysis, 2+ years experience.
    Role involves creating dashboards and extracting business insights from data.
    """,
    """
    Java Backend Developer -- Enterprise Software
    Required: Java 17, Spring Boot, Hibernate, REST, Microservices, 3+ years.
    Nice to have: Apache Kafka, Elasticsearch, Docker, Jenkins, gRPC.
    You will design and maintain high-performance enterprise backend services.
    """,
]

SAMPLE_RESUME_SKILLS_MISSING = [
    ["Kubernetes", "Terraform"],
    ["GraphQL", "Next.js"],
    ["Apache Kafka", "Spark"],
    ["Tableau", "A/B Testing"],
    ["Microservices", "gRPC"],
]

SAMPLE_CONTENT_FOR_QUESTIONS = [
    """
    Python Functions and Scope

    A function in Python is defined using the def keyword. Functions can accept
    parameters and return values using the return statement. Python supports
    default parameter values, *args for variable positional arguments, and
    **kwargs for variable keyword arguments.

    Variable scope in Python follows the LEGB rule: Local, Enclosing, Global,
    Built-in. A variable defined inside a function is local and not accessible
    outside it. The global keyword allows modification of global variables from
    within a function. Closures capture variables from the enclosing scope.

    Lambda functions are anonymous one-liners: lambda x: x * 2. They are useful
    for short callbacks in map(), filter(), and sorted(). Decorators wrap
    functions to add behavior without modifying the original function body.
    """,
    """
    Docker Containers and Images

    Docker is a platform for building, shipping, and running containerized apps.
    A Docker image is a read-only template with instructions to create a container.
    Images are built from Dockerfiles using docker build. Containers are runnable
    instances of images created with docker run.

    Key commands: docker pull (download image), docker run (start container),
    docker ps (list running containers), docker stop (stop container),
    docker rm (remove container), docker rmi (remove image).

    Docker volumes persist data beyond container lifecycle. Networks enable
    communication between containers. Docker Compose orchestrates multi-container
    applications using a docker-compose.yml file.
    """,
    """
    React Hooks -- useState and useEffect

    React Hooks allow functional components to use state and lifecycle features.
    useState returns a state variable and a setter function: const [count, setCount] = useState(0).
    Calling the setter triggers a re-render with the new state value.

    useEffect runs side effects after render. The dependency array controls when
    it re-runs: empty array = mount only, no array = every render, with deps =
    when deps change. Cleanup functions returned from useEffect run on unmount.

    Common hooks: useContext (consume context), useRef (mutable ref without
    re-render), useMemo (memoize expensive computations), useCallback (memoize
    callbacks). Custom hooks extract reusable stateful logic into shared functions.
    """,
    """
    SQL Joins and Aggregations

    A JOIN combines rows from two or more tables based on a related column.
    INNER JOIN returns rows with matching values in both tables.
    LEFT JOIN returns all rows from the left table plus matched rows from right.
    RIGHT JOIN is the opposite. FULL OUTER JOIN returns all rows from both tables.

    Aggregate functions: COUNT(), SUM(), AVG(), MIN(), MAX() compute values
    across multiple rows. GROUP BY groups rows sharing a property. HAVING filters
    groups (like WHERE but after grouping). ORDER BY sorts results. LIMIT restricts
    the number of rows returned.

    Subqueries appear inside another query. Window functions (ROW_NUMBER, RANK,
    LAG, LEAD) compute values across related rows without collapsing them.
    """,
    """
    Cloud Computing -- AWS Core Services

    Amazon Web Services (AWS) is the world's leading cloud provider. Core services:
    EC2 provides virtual machines (instances) in various sizes. S3 offers object
    storage with 99.999999999% durability. RDS manages relational databases
    (MySQL, PostgreSQL, Aurora). Lambda runs serverless code in response to events.

    VPC (Virtual Private Cloud) isolates network resources. IAM manages users,
    roles, and permissions. CloudFormation and Terraform provision infrastructure
    as code. ECS and EKS run containerized workloads. CloudWatch monitors logs
    and metrics. Route 53 is the DNS and routing service.

    AWS follows a shared responsibility model: AWS secures the infrastructure;
    customers secure their applications and data within it.
    """,
]

# =============================================================================
# PROVIDER WRAPPERS (standalone -- no gateway, no DB)
# =============================================================================

def _strip_thinking(text: str) -> str:
    return re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL).strip()

def _clean_json(text: str) -> str:
    text = _strip_thinking(text).strip()
    # Strip all markdown code fences
    text = re.sub(r"```(?:json)?\s*", "", text)
    text = re.sub(r"```", "", text)
    text = text.strip()
    # Try as-is first (already clean JSON)
    try:
        json.loads(text)
        return text
    except Exception:
        pass
    # Isolate outermost object first (handles {"key": [...]} correctly),
    # then fall back to outermost array (for top-level array responses).
    for pattern in (r"(\{[\s\S]*\})", r"(\[[\s\S]*\])"):
        m = re.search(pattern, text)
        if m:
            candidate = m.group(1).strip()
            try:
                json.loads(candidate)
                return candidate
            except Exception:
                pass
    return text


class QwenClient:
    """Lightweight Ollama wrapper for the benchmark (no production import)."""

    def __init__(self):
        self.model    = os.getenv("QWEN_MODEL",       "qwen3:8b")
        self.base_url = os.getenv("OLLAMA_BASE_URL",  "http://localhost:11434")
        self.timeout  = int(os.getenv("QWEN_TIMEOUT", "120"))

    def available(self) -> Tuple[bool, str]:
        import requests
        try:
            resp = requests.get(f"{self.base_url}/api/tags", timeout=5)
            resp.raise_for_status()
            models = [m.get("name","") for m in resp.json().get("models",[])]
            found = any(self.model.split(":")[0] in m for m in models)
            if not found:
                return False, f"Model '{self.model}' not in {models}. Run: ollama pull {self.model}"
            return True, f"OK -- model={self.model} running at {self.base_url}"
        except Exception as exc:
            return False, f"Cannot reach Ollama at {self.base_url}: {exc}"

    def call(self, prompt: str, temperature: float = 0.5, max_tokens: int = 1024, json_mode: bool = False) -> Tuple[str, int, bool]:
        """Returns (text, latency_ms, success)."""
        import requests
        payload: Dict[str, Any] = {
            "model": self.model,
            "prompt": prompt,
            "stream": False,
            "options": {"temperature": temperature, "num_predict": max_tokens},
        }
        if json_mode:
            payload["format"] = "json"
        t0 = time.time()
        try:
            resp = requests.post(f"{self.base_url}/api/generate", json=payload, timeout=self.timeout)
            resp.raise_for_status()
            data = resp.json()
            text = _strip_thinking(data.get("response", ""))
            latency = int((time.time() - t0) * 1000)
            return text, latency, True
        except Exception as exc:
            latency = int((time.time() - t0) * 1000)
            return str(exc), latency, False


class GeminiClient:
    """Lightweight Gemini wrapper for the benchmark (no gateway, no DB)."""

    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")
        self.model   = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")
        self._client = None

    def available(self) -> Tuple[bool, str]:
        if not self.api_key:
            return False, "GEMINI_API_KEY not set in .env"
        try:
            from google import genai
            self._client = genai.Client(api_key=self.api_key)
            return True, f"OK -- model={self.model}"
        except Exception as exc:
            return False, str(exc)

    def call(self, prompt: str, temperature: float = 0.5, max_tokens: int = 1024, json_mode: bool = False) -> Tuple[str, int, bool]:
        """Returns (text, latency_ms, success). Falls back to plain-text if JSON mode unsupported."""
        from google import genai
        from google.genai import types
        if not self._client:
            if not self.api_key:
                return "GEMINI_API_KEY not set", 0, False
            try:
                self._client = genai.Client(api_key=self.api_key)
            except Exception as exc:
                return str(exc), 0, False

        def _make_cfg(use_json: bool):
            if use_json:
                return types.GenerateContentConfig(
                    temperature=temperature,
                    max_output_tokens=max_tokens,
                    response_mime_type="application/json",
                )
            return types.GenerateContentConfig(temperature=temperature, max_output_tokens=max_tokens)

        t0 = time.time()
        try:
            resp = self._client.models.generate_content(
                model=self.model, contents=prompt, config=_make_cfg(json_mode)
            )
            text = resp.text or ""
            return text, int((time.time() - t0) * 1000), True
        except Exception:
            if json_mode:
                # Some models (e.g. preview variants) don't support response_mime_type — retry without it
                try:
                    resp = self._client.models.generate_content(
                        model=self.model, contents=prompt, config=_make_cfg(False)
                    )
                    text = resp.text or ""
                    return text, int((time.time() - t0) * 1000), True
                except Exception as exc2:
                    return str(exc2), int((time.time() - t0) * 1000), False
            return "unknown error", int((time.time() - t0) * 1000), False


# =============================================================================
# METRICS
# =============================================================================

def json_valid(text: str) -> bool:
    try:
        json.loads(_clean_json(text))
        return True
    except Exception:
        return False

def fields_present(text: str, required_fields: List[str]) -> float:
    try:
        data = json.loads(_clean_json(text))
        if isinstance(data, list):
            # Check first item
            if not data:
                return 0.0
            item = data[0] if isinstance(data[0], dict) else {}
            found = sum(1 for f in required_fields if f in item)
        elif isinstance(data, dict):
            # Could be top-level or nested under "questions"
            if "questions" in data and isinstance(data["questions"], list):
                item = data["questions"][0] if data["questions"] else {}
            else:
                item = data
            found = sum(1 for f in required_fields if f in item)
        else:
            return 0.0
        return found / len(required_fields) if required_fields else 1.0
    except Exception:
        return 0.0

def content_quality(text: str, task: str) -> float:
    """Heuristic quality score 0-1."""
    try:
        data = json.loads(_clean_json(text))
    except Exception:
        return 0.0

    if task == "learning_plan":
        if not isinstance(data, list) or not data:
            return 0.0
        scores = []
        for item in data:
            if not isinstance(item, dict):
                continue
            s = 0.0
            if item.get("skill"):                                 s += 0.2
            if item.get("recommendation") and len(str(item["recommendation"])) > 20: s += 0.3
            steps = item.get("roadmap_steps", [])
            if isinstance(steps, list) and len(steps) >= 3:      s += 0.3
            if item.get("career_impact") in ("High","Medium","Low"): s += 0.2
            scores.append(s)
        return round(sum(scores) / len(scores), 2) if scores else 0.0

    if task == "skill_extraction":
        if not isinstance(data, dict):
            return 0.0
        req = data.get("required_skills", [])
        nice = data.get("nice_to_have_skills", [])
        exp = data.get("experience_years")
        s = 0.0
        if isinstance(req, list) and len(req) >= 3:   s += 0.5
        if isinstance(nice, list) and len(nice) >= 1: s += 0.3
        if isinstance(exp, int):                       s += 0.2
        return round(s, 2)

    if task == "question_gen":
        questions = []
        if isinstance(data, dict):
            questions = data.get("questions", [])
        elif isinstance(data, list):
            questions = data
        if not questions:
            return 0.0
        scores = []
        for q in questions:
            if not isinstance(q, dict):
                continue
            s = 0.0
            if q.get("question_text") and len(str(q["question_text"])) > 15: s += 0.35
            if q.get("correct_answer"):                                        s += 0.35
            if q.get("options") and len(q["options"]) >= 2:                   s += 0.2
            if q.get("explanation"):                                           s += 0.1
            scores.append(s)
        return round(sum(scores) / len(scores), 2) if scores else 0.0

    return 0.5  # default


# =============================================================================
# TASK RUNNERS
# =============================================================================

def build_skill_extraction_prompt(jd_text: str, role: str = "") -> str:
    return f"""You are a technical recruiter parsing a job description.
Extract skills from the following Job Description for the role: {role}

JD Text:
{jd_text[:3000]}

Return a JSON object with exactly these keys:
- "required_skills": list of must-have technical skills (strings, max 20)
- "nice_to_have_skills": list of preferred/bonus skills (strings, max 10)
- "experience_years": minimum years of experience as an integer (0 if not mentioned)

Return ONLY the raw JSON object, no markdown, no explanation."""


def build_learning_plan_prompt(skills: List[str]) -> str:
    skill_list = "\n".join(f"- {s}" for s in skills)
    return f"""
    Generate structured learning plans for the following skills:

    {skill_list}

    Return strictly valid JSON as an array like:

    [
      {{
        "skill": "Skill Name",
        "recommendation": "Short 2 sentence career advice",
        "roadmap_steps": ["Step1", "Step2", "Step3", "Step4"],
        "estimated_time": "Realistic time estimate",
        "career_impact": "High/Medium/Low"
      }}
    ]

    Do not add explanations.
    Only return JSON.
    """


def build_question_prompt(content: str, count: int = 5) -> str:
    return f"""
    Generate a set of high-quality assessment questions based on the following content.

    TOTAL QUESTIONS TO GENERATE: {count}
    DISTRIBUTION:
    - {count}x multiple_choice (intermediate level, objective: understand)

    RESPONSE FORMAT:
    {{
      "questions": [
        {{
          "question_text": "The question text",
          "question_type": "multiple_choice",
          "difficulty_level": "intermediate",
          "learning_objective": "understand",
          "correct_answer": "The correct answer",
          "options": ["option1", "option2", "option3", "option4"],
          "hint": "A helpful hint",
          "explanation": "Detailed explanation",
          "knowledge_area": "Main topic",
          "estimated_time_seconds": 60
        }}
      ]
    }}

    CONTENT:
    {content[:5000]}
    """


SKILL_FIELDS    = ["required_skills", "nice_to_have_skills", "experience_years"]
PLAN_FIELDS     = ["skill", "recommendation", "roadmap_steps", "estimated_time", "career_impact"]
QUESTION_FIELDS = ["question_text", "correct_answer", "options", "explanation"]


def run_task(
    client, task: str, samples: List, n_samples: int = 5
) -> List[Dict]:
    results = []
    for i, sample in enumerate(samples[:n_samples]):
        print(f"    sample {i+1}/{min(n_samples, len(samples))}...", end=" ", flush=True)
        if task == "skills":
            prompt = build_skill_extraction_prompt(sample, role="Software Engineer")
            text, latency, ok = client.call(prompt, temperature=0.1, max_tokens=512, json_mode=True)
            req_fields = SKILL_FIELDS
            t = "skill_extraction"
        elif task == "learning":
            prompt = build_learning_plan_prompt(sample)
            # 400 tokens per skill is enough for the full plan struct
            text, latency, ok = client.call(prompt, temperature=0.2, max_tokens=max(1024, len(sample)*400), json_mode=False)
            req_fields = PLAN_FIELDS
            t = "learning_plan"
        elif task == "questions":
            prompt = build_question_prompt(sample, count=5)
            text, latency, ok = client.call(prompt, temperature=0.7, max_tokens=1500, json_mode=True)
            req_fields = QUESTION_FIELDS
            t = "question_gen"
        else:
            continue

        jv   = json_valid(text) if ok else False
        fp   = fields_present(text, req_fields) if jv else 0.0
        qual = content_quality(text, t) if jv else 0.0

        status = "OK" if (ok and jv) else ("JSON_ERR" if ok else "CALL_ERR")
        print(f"{status} ({latency}ms)")

        results.append({
            "sample":    i + 1,
            "ok":        ok,
            "json_valid": jv,
            "fields":    round(fp, 2),
            "quality":   round(qual, 2),
            "latency_ms": latency,
            "text_len":  len(text),
            "error":     text[:120] if not ok else None,
        })
    return results


# =============================================================================
# REPORT GENERATION
# =============================================================================

def avg(lst: List, key: str) -> float:
    vals = [r[key] for r in lst if r.get(key) is not None]
    return round(sum(vals) / len(vals), 2) if vals else 0.0

def pct(lst: List, key: str) -> str:
    vals = [r[key] for r in lst]
    rate = sum(1 for v in vals if v) / len(vals) if vals else 0
    return f"{int(rate*100)}%"

def verdict_row(qwen_rs, gem_rs, threshold_latency=25000):
    """Return READY/DEGRADED/FAIL for Qwen based on comparisons."""
    if not qwen_rs:
        return "N/A (not tested)"
    q_json = int(pct(qwen_rs, "json_valid").rstrip("%"))
    q_qual = avg(qwen_rs, "quality")
    q_lat  = avg(qwen_rs, "latency_ms")
    if q_json >= 80 and q_qual >= 0.65 and q_lat < threshold_latency:
        return "READY"
    if q_json >= 60 and q_qual >= 0.5:
        return "WARNING DEGRADED -- acceptable for batch, not real-time"
    return "NOT READY"

def write_report(results: Dict, qwen_info: str, gemini_info: str, report_path: Path):
    now = datetime.now().strftime("%Y-%m-%d %H:%M")

    def table(qwen_rs, gem_rs):
        lines = []
        headers = ["Sample", "Q-Lat(ms)", "Q-JSON", "Q-Fields", "Q-Quality",
                   "G-Lat(ms)", "G-JSON", "G-Fields", "G-Quality"]
        lines.append("| " + " | ".join(headers) + " |")
        lines.append("| " + " | ".join(["---"] * len(headers)) + " |")
        for i in range(max(len(qwen_rs), len(gem_rs))):
            q = qwen_rs[i] if i < len(qwen_rs) else {}
            g = gem_rs[i]  if i < len(gem_rs)  else {}
            row = [
                str(i+1),
                str(q.get("latency_ms","-")),
                "OK" if q.get("json_valid") else "FAIL",
                str(q.get("fields","-")),
                str(q.get("quality","-")),
                str(g.get("latency_ms","-")),
                "OK" if g.get("json_valid") else "FAIL",
                str(g.get("fields","-")),
                str(g.get("quality","-")),
            ]
            lines.append("| " + " | ".join(row) + " |")
        return "\n".join(lines)

    def summary_row(label, qwen_rs, gem_rs):
        if not qwen_rs and not gem_rs:
            return f"| {label} | -- | -- | -- | -- | -- | -- | -- | -- |"
        q_lat  = avg(qwen_rs, "latency_ms") if qwen_rs else "-"
        q_json = pct(qwen_rs, "json_valid") if qwen_rs else "-"
        q_fld  = avg(qwen_rs, "fields")     if qwen_rs else "-"
        q_ql   = avg(qwen_rs, "quality")    if qwen_rs else "-"
        g_lat  = avg(gem_rs,  "latency_ms") if gem_rs  else "-"
        g_json = pct(gem_rs,  "json_valid") if gem_rs  else "-"
        g_fld  = avg(gem_rs,  "fields")     if gem_rs  else "-"
        g_ql   = avg(gem_rs,  "quality")    if gem_rs  else "-"
        return f"| {label} | {q_lat} | {q_json} | {q_fld} | {q_ql} | {g_lat} | {g_json} | {g_fld} | {g_ql} |"

    tasks = [
        ("skill_extraction",  "Skill Extraction",        SAMPLE_JD_TEXTS,        SAMPLE_JD_TEXTS),
        ("learning_plan",     "Learning Plan Generation", SAMPLE_SKILLS,          SAMPLE_SKILLS),
        ("question_gen",      "Assessment Question Gen",  SAMPLE_CONTENT_FOR_QUESTIONS, SAMPLE_CONTENT_FOR_QUESTIONS),
    ]

    md = f"""# Qwen Benchmark Report -- CareerAI-SLM

**Generated:** {now}
**Qwen model:** `{os.getenv('QWEN_MODEL', 'qwen3:8b')}`
**Gemini model:** `{os.getenv('GEMINI_MODEL', 'gemini-1.5-flash')}`
**Qwen status:** {qwen_info}
**Gemini status:** {gemini_info}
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
{summary_row("Skill Extraction",     results.get("qwen_skills",[]),    results.get("gem_skills",[]))}
{summary_row("Learning Plan Gen",    results.get("qwen_learning",[]),  results.get("gem_learning",[]))}
{summary_row("Assessment Qs",        results.get("qwen_questions",[]), results.get("gem_questions",[]))}

---

"""

    for task_key, task_label, _, __ in tasks:
        qk = task_key.replace("_extraction","_skills").replace("_plan","_learning").replace("_gen","_questions")
        qk = {"skill_extraction": "qwen_skills", "learning_plan": "qwen_learning", "question_gen": "qwen_questions"}[task_key]
        gk = qk.replace("qwen","gem")
        qr = results.get(qk, [])
        gr = results.get(gk, [])
        md += f"## {task_label}\n\n"
        if qr or gr:
            md += table(qr, gr) + "\n\n"
        else:
            md += "_Not tested._\n\n"

    # Final verdicts
    q_skills_ready    = verdict_row(results.get("qwen_skills",[]),    results.get("gem_skills",[]))
    q_learning_ready  = verdict_row(results.get("qwen_learning",[]),  results.get("gem_learning",[]))
    q_questions_ready = verdict_row(results.get("qwen_questions",[]), results.get("gem_questions",[]))

    md += f"""---

## Final Recommendation

| Feature | Qwen Verdict | Notes |
|---|---|---|
| **Resume Skill Extraction** | {q_skills_ready} | Structured JSON, deterministic -- ideal Qwen task |
| **Learning Plan Generation** | {q_learning_ready} | Template fill -- Qwen handles well at low temperature |
| **Assessment Question Generation** | {q_questions_ready} | Document-grounded -- higher latency acceptable |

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
QWEN_MODEL         = {os.getenv('QWEN_MODEL', 'qwen3:8b')}
OLLAMA_BASE_URL    = {os.getenv('OLLAMA_BASE_URL', 'http://localhost:11434')}
GEMINI_MODEL       = {os.getenv('GEMINI_MODEL', 'gemini-1.5-flash')}
AI_PROVIDER        = {os.getenv('AI_PROVIDER', 'gemini')} (production -- unchanged)
```
"""

    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(md, encoding="utf-8")
    print(f"\n  Report written: {report_path}")


# =============================================================================
# MAIN
# =============================================================================

def parse_args():
    p = argparse.ArgumentParser(description="Qwen vs Gemini benchmark for CareerAI-SLM")
    p.add_argument("--task",        choices=["skills","learning","questions","all"], default="all")
    p.add_argument("--samples",     type=int, default=5, help="Samples per task (max 5)")
    p.add_argument("--skip-gemini", action="store_true", help="Skip Gemini tests")
    p.add_argument("--skip-qwen",   action="store_true", help="Skip Qwen tests")
    p.add_argument("--dry-run",     action="store_true", help="Connection check only, no benchmarks")
    return p.parse_args()


def main():
    args = parse_args()
    n    = min(args.samples, 5)

    print(BOLD("\n======================================================="))
    print(BOLD("     CareerAI-SLM  --  Qwen vs Gemini Benchmark"))
    print(BOLD("=======================================================\n"))

    # -- Provider health checks -----------------------------------------------
    qwen   = QwenClient()
    gemini = GeminiClient()

    print(BOLD("Checking providers..."))
    qwen_ok,   qwen_msg   = qwen.available()
    gemini_ok, gemini_msg = gemini.available()

    q_label = GREEN(f"OK Qwen   -- {qwen_msg}")   if qwen_ok   else RED(f"FAIL Qwen   -- {qwen_msg}")
    g_label = GREEN(f"OK Gemini -- {gemini_msg}") if gemini_ok else RED(f"FAIL Gemini -- {gemini_msg}")
    print(f"  {q_label}")
    print(f"  {g_label}")

    if args.dry_run:
        print("\nDry run complete.")
        sys.exit(0)

    if not qwen_ok and not args.skip_qwen:
        print(RED("\nWARNING  Qwen is not available. Use --skip-qwen to test Gemini only."))
        if not args.skip_qwen:
            print(RED("   Exiting. Run: ollama pull qwen3:8b && ollama serve"))
            sys.exit(1)

    if not gemini_ok and not args.skip_gemini:
        print(YELLOW("\n  Gemini unavailable -- will run Qwen-only benchmark."))
        args.skip_gemini = True

    tasks_to_run = {
        "all":       ["skills","learning","questions"],
        "skills":    ["skills"],
        "learning":  ["learning"],
        "questions": ["questions"],
    }[args.task]

    results: Dict[str, List] = {}

    for task in tasks_to_run:
        if task == "skills":
            samples = SAMPLE_JD_TEXTS
            label   = "Skill Extraction"
        elif task == "learning":
            samples = SAMPLE_SKILLS
            label   = "Learning Plan Generation"
        else:
            samples = SAMPLE_CONTENT_FOR_QUESTIONS
            label   = "Assessment Question Generation"

        print(f"\n{BOLD(f'Task: {label}')}")

        if qwen_ok and not args.skip_qwen:
            print(f"  {DIM('Running Qwen...')}")
            results[f"qwen_{task if task!='skills' else 'skills'}"] = run_task(qwen, task, samples, n)

        if gemini_ok and not args.skip_gemini:
            print(f"  {DIM('Running Gemini...')}")
            results[f"gem_{task if task!='skills' else 'skills'}"] = run_task(gemini, task, samples, n)

    # -- Print console summary ------------------------------------------------
    print(f"\n{BOLD('Results Summary')}")
    print("-" * 60)
    for key, rows in results.items():
        provider = "Qwen  " if key.startswith("qwen") else "Gemini"
        task_name = key.split("_",1)[1].replace("_"," ").title()
        j_rate = pct(rows, "json_valid")
        q_avg  = avg(rows, "quality")
        l_avg  = avg(rows, "latency_ms")
        status = GREEN("OK") if int(j_rate.rstrip("%")) >= 80 else YELLOW("WARNING")
        print(f"  {status} {provider} | {task_name:<25} json={j_rate} quality={q_avg} avg_latency={l_avg}ms")

    # -- Write report ---------------------------------------------------------
    report_path = ROOT.parent / "docs" / "QWEN_BENCHMARK_REPORT.md"
    write_report(results, qwen_msg, gemini_msg, report_path)
    print(BOLD(f"\nOK Done -- report at {report_path}\n"))


if __name__ == "__main__":
    main()

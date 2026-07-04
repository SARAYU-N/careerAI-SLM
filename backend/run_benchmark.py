"""Standalone benchmark: Qwen3:8b vs Gemini for Resume Analysis tasks."""
import sys, os, json, time, re

sys.path.insert(0, ".")
os.environ.setdefault("MONGODB_URL", "mongodb://localhost:27017")
os.environ.setdefault("GEMINI_API_KEY", "AIzaSyA1HuZiv4edkssjOvVKIqV17DJfXnBNrGU")
os.environ.setdefault("GEMINI_MODEL", "gemini-1.5-flash")

from app.services.ai.qwen_provider import QwenProvider
from app.services.ai_gateway import ai_gateway as gw

qwen = QwenProvider()

# ── Sample data ────────────────────────────────────────────────────
SKILL_SAMPLES = [
    ["Kubernetes", "TensorFlow", "System Design"],
    ["AWS Lambda", "Docker", "CI/CD Pipelines"],
    ["React.js", "TypeScript", "GraphQL"],
    ["Apache Kafka", "Spark", "Data Pipelines"],
    ["Machine Learning", "Python", "SQL"],
]

JD_SAMPLES = [
    ("Senior Backend", "5+ years Python, FastAPI, PostgreSQL, Redis, Docker, Kubernetes, AWS."),
    ("ML Engineer",    "3+ years ML, TensorFlow/PyTorch, Python, pandas, sklearn, MLflow, SageMaker."),
    ("Frontend Dev",   "React, TypeScript, GraphQL, Jest, Webpack. Nice to have: Next.js, Redux."),
    ("Data Engineer",  "Spark, Kafka, Airflow, Python, SQL, dbt, Snowflake, 4+ years."),
    ("DevOps",         "Kubernetes, Terraform, CI/CD, AWS, Docker, Helm, Prometheus. 3+ years."),
]

CONTENT = """
Python is a versatile programming language used in data science and web development.
Key concepts: variables (int, float, str, list, dict), control flow (if/else, for, while),
functions (def, return, *args, **kwargs), classes (inheritance, encapsulation),
exception handling (try/except/finally), list comprehensions, generators, decorators.
Standard library: os, sys, json, datetime, collections.
Data science: NumPy arrays, Pandas DataFrames, Matplotlib visualization.
"""


def score_plans(plans, skills):
    if not isinstance(plans, list) or not plans:
        return 0.0
    required = {"skill", "recommendation", "roadmap_steps", "estimated_time", "career_impact"}
    scores = []
    for p in plans:
        if not isinstance(p, dict):
            continue
        f = len(required & set(p.keys())) / len(required)
        s = min(1.0, len(p.get("roadmap_steps", [])) / 3) if isinstance(p.get("roadmap_steps"), list) else 0.0
        r = min(1.0, len(str(p.get("recommendation", "")).split()) / 10)
        scores.append(f * 0.5 + s * 0.3 + r * 0.2)
    return round(sum(scores) / len(scores), 3) if scores else 0.0


def score_skills(res):
    if not isinstance(res, dict):
        return 0.0
    req = res.get("required_skills", [])
    nice = res.get("nice_to_have_skills", [])
    exp = res.get("experience_years")
    fields_ok = isinstance(req, list) and isinstance(nice, list) and isinstance(exp, int)
    content = min(1.0, (len(req) + len(nice)) / 8)
    return round((0.5 if fields_ok else 0.0) + content * 0.5, 3)


def score_questions(res):
    if not isinstance(res, dict):
        return 0.0
    qs = res.get("questions", [])
    if not qs:
        return 0.0
    required = {"question_text", "correct_answer", "question_type"}
    scores = []
    for q in qs:
        if not isinstance(q, dict):
            continue
        f = len(required & set(q.keys())) / len(required)
        has_opts = isinstance(q.get("options"), list) and len(q.get("options", [])) >= 2
        scores.append(f * 0.7 + (0.3 if has_opts else 0.0))
    return round(sum(scores) / len(scores), 3) if scores else 0.0


def gemini_call(prompt, config=None):
    t0 = time.time()
    try:
        res = gw.generate_content_sync(prompt=prompt, user_id="bench", task_type="benchmark", config=config)
        ms = int((time.time() - t0) * 1000)
        if res.get("fallback") or res.get("error"):
            return None, ms, res.get("error", "fallback")[:80]
        text = re.sub(r"```json|```", "", res["text"]).strip()
        start = text.find("[") if text.find("[") != -1 and (text.find("{") == -1 or text.find("[") < text.find("{")) else text.find("{")
        if start != -1:
            end = text.rfind("]") if text.find("[") == start else text.rfind("}")
            text = text[start:end + 1]
        return json.loads(text), ms, None
    except Exception as e:
        return None, int((time.time() - t0) * 1000), str(e)[:80]


results = {"learning_plan": [], "skill_extraction": [], "question_gen": []}

# ── 1. Learning Plan Generation ────────────────────────────────────
print("\n[1/3] LEARNING PLAN GENERATION (5 samples)")
for i, skills in enumerate(SKILL_SAMPLES):
    row = {"sample": i + 1, "skills": skills}

    t0 = time.time()
    plans_q = qwen.generate_learning_plan(skills)
    row["qwen_ms"] = int((time.time() - t0) * 1000)
    row["qwen_pass"] = isinstance(plans_q, list) and len(plans_q) > 0
    row["qwen_quality"] = score_plans(plans_q, skills)
    row["qwen_count"] = len(plans_q) if isinstance(plans_q, list) else 0

    skill_list = "\n".join(f"- {s}" for s in skills)
    prompt_g = (
        "Generate structured learning plans for the following skills:\n"
        + skill_list
        + '\nReturn strictly valid JSON as an array like:\n'
        + '[{"skill":"Name","recommendation":"2 sentences","roadmap_steps":["S1","S2","S3","S4"],'
        + '"estimated_time":"X weeks","career_impact":"High/Medium/Low"}]\n'
        + "Only return JSON."
    )
    plans_g, ms_g, err_g = gemini_call(prompt_g)
    row["gemini_ms"] = ms_g
    row["gemini_pass"] = isinstance(plans_g, list) and len(plans_g) > 0
    row["gemini_quality"] = score_plans(plans_g, skills) if plans_g else 0.0
    row["gemini_count"] = len(plans_g) if isinstance(plans_g, list) else 0
    row["gemini_error"] = err_g

    results["learning_plan"].append(row)
    print(f"  S{i+1} {str(skills)[:45]}")
    print(f"       Qwen  {'PASS' if row['qwen_pass'] else 'FAIL'}  {row['qwen_ms']:5}ms  q={row['qwen_quality']:.2f}  n={row['qwen_count']}")
    print(f"       Gemini{'PASS' if row['gemini_pass'] else 'FAIL'}  {row['gemini_ms']:5}ms  q={row['gemini_quality']:.2f}  n={row['gemini_count']}  err={err_g}")

# ── 2. Skill Extraction ────────────────────────────────────────────
print("\n[2/3] SKILL EXTRACTION FROM JD (5 samples)")
for i, (role, jd) in enumerate(JD_SAMPLES):
    row = {"sample": i + 1, "role": role}

    t0 = time.time()
    res_q = qwen.extract_skills(jd, role=role)
    row["qwen_ms"] = int((time.time() - t0) * 1000)
    row["qwen_pass"] = isinstance(res_q, dict) and "required_skills" in res_q
    row["qwen_quality"] = score_skills(res_q)
    row["qwen_req"] = len(res_q.get("required_skills", [])) if isinstance(res_q, dict) else 0

    prompt_g = (
        f"You are a technical recruiter. Extract skills from this JD for role: {role}\n"
        f"JD: {jd}\n"
        'Return ONLY this JSON: {"required_skills":["..."],"nice_to_have_skills":["..."],"experience_years":0}'
    )
    res_g, ms_g, err_g = gemini_call(prompt_g)
    row["gemini_ms"] = ms_g
    row["gemini_pass"] = isinstance(res_g, dict) and "required_skills" in res_g if res_g else False
    row["gemini_quality"] = score_skills(res_g) if res_g else 0.0
    row["gemini_req"] = len(res_g.get("required_skills", [])) if isinstance(res_g, dict) else 0
    row["gemini_error"] = err_g

    results["skill_extraction"].append(row)
    print(f"  S{i+1} {role:<25}")
    print(f"       Qwen  {'PASS' if row['qwen_pass'] else 'FAIL'}  {row['qwen_ms']:5}ms  q={row['qwen_quality']:.2f}  req={row['qwen_req']}")
    print(f"       Gemini{'PASS' if row['gemini_pass'] else 'FAIL'}  {row['gemini_ms']:5}ms  q={row['gemini_quality']:.2f}  req={row['gemini_req']}  err={err_g}")

# ── 3. Assessment Question Generation ──────────────────────────────
print("\n[3/3] ASSESSMENT QUESTION GENERATION (3 runs)")
for i in range(3):
    row = {"sample": i + 1}

    t0 = time.time()
    res_q = qwen.generate_questions(CONTENT, total_count=5)
    row["qwen_ms"] = int((time.time() - t0) * 1000)
    row["qwen_pass"] = isinstance(res_q.get("questions"), list) and len(res_q.get("questions", [])) > 0
    row["qwen_quality"] = score_questions(res_q)
    row["qwen_count"] = len(res_q.get("questions", []))

    prompt_g = (
        "Generate 5 multiple_choice assessment questions (intermediate) from this content.\n"
        'RESPONSE FORMAT: {"questions":[{"question_text":"Q","question_type":"multiple_choice",'
        '"correct_answer":"A","options":["A","B","C","D"],"explanation":"E","knowledge_area":"T"}]}\n'
        f"CONTENT:\n{CONTENT}"
    )
    try:
        from google.genai import types as _t
        res_g, ms_g, err_g = gemini_call(
            prompt_g,
            config=_t.GenerateContentConfig(response_mime_type="application/json", temperature=0.7),
        )
    except Exception:
        res_g, ms_g, err_g = gemini_call(prompt_g)
    row["gemini_ms"] = ms_g
    row["gemini_pass"] = isinstance(res_g.get("questions") if res_g else None, list) and len((res_g or {}).get("questions", [])) > 0
    row["gemini_quality"] = score_questions(res_g) if res_g else 0.0
    row["gemini_count"] = len(res_g.get("questions", [])) if res_g else 0
    row["gemini_error"] = err_g

    results["question_gen"].append(row)
    print(f"  S{i+1}")
    print(f"       Qwen  {'PASS' if row['qwen_pass'] else 'FAIL'}  {row['qwen_ms']:5}ms  q={row['qwen_quality']:.2f}  n={row['qwen_count']}")
    print(f"       Gemini{'PASS' if row['gemini_pass'] else 'FAIL'}  {row['gemini_ms']:5}ms  q={row['gemini_quality']:.2f}  n={row['gemini_count']}  err={err_g}")

# ── Summary ────────────────────────────────────────────────────────
print("\n" + "=" * 64)
print("SUMMARY")
print("=" * 64)
for task, rows in results.items():
    n = len(rows)
    qp = sum(1 for r in rows if r.get("qwen_pass"))
    gp = sum(1 for r in rows if r.get("gemini_pass"))
    qq = sum(r.get("qwen_quality", 0) for r in rows) / n
    gq = sum(r.get("gemini_quality", 0) for r in rows) / n
    qm = sum(r.get("qwen_ms", 0) for r in rows) / n
    gm = sum(r.get("gemini_ms", 0) for r in rows) / n
    print(f"\n  {task.upper().replace('_', ' ')}")
    print(f"    Qwen  : pass={qp}/{n}  avg_quality={qq:.2f}  avg_latency={qm:.0f}ms")
    print(f"    Gemini: pass={gp}/{n}  avg_quality={gq:.2f}  avg_latency={gm:.0f}ms")

with open("benchmark_results.json", "w") as f:
    json.dump(results, f, indent=2)
print("\nResults saved to benchmark_results.json")

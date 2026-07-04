import logging
import pdfplumber
from docx import Document
import re
from app.services.resume.onet_skills import ONET_SKILLS
from app.services.resume.onet_categories import ONET_CATEGORIES

logger = logging.getLogger(__name__)


# ==========================================================
# TEXT EXTRACTION FUNCTIONS
# ==========================================================

def extract_text_from_pdf(file_path):
    text = ""
    with pdfplumber.open(file_path) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text()
            if page_text:
                text += page_text + "\n"
    return text


def extract_text_from_docx(file_path):
    doc = Document(file_path)
    return "\n".join([para.text for para in doc.paragraphs])


# ==========================================================
# SECTION EXTRACTION (For Resume)
# ==========================================================

def extract_sections(text):
    sections = {
        "skills": [],
        "education": [],
        "experience": [],
        "projects": []
    }

    lines = text.split("\n")
    current_section = None

    for line in lines:
        clean_line = line.strip().lower()

        if re.search(r"\bskills\b", clean_line):
            current_section = "skills"
        elif re.search(r"\beducation\b", clean_line):
            current_section = "education"
        elif re.search(r"\bexperience\b", clean_line):
            current_section = "experience"
        elif re.search(r"\bprojects\b", clean_line):
            current_section = "projects"

        # Always append the line (no continue) so content on the same line
        # as the section header is captured, e.g. "Skills: Python, Java, C++"
        if current_section and clean_line:
            sections[current_section].append(line.strip())

    return sections


# ==========================================================
# O*NET SKILL NORMALIZATION (Robust & Case-Insensitive)
# ==========================================================
_ONET_PATTERNS = None

def _build_onet_patterns():
    """Pre-compile regex patterns once at first call instead of rebuilding per line."""
    global _ONET_PATTERNS
    if _ONET_PATTERNS is not None:
        return _ONET_PATTERNS
    _ONET_PATTERNS = []
    for canonical, data in ONET_SKILLS.items():
        for alias in data["aliases"]:
            escaped = re.escape(alias.lower())
            if re.search(r"\w$", alias):
                pattern = re.compile(rf"\b{escaped}\b")
            else:
                pattern = re.compile(rf"\b{escaped}(?!\w)")
            _ONET_PATTERNS.append((pattern, canonical))
    return _ONET_PATTERNS


def normalize_with_onet(skill_lines):
    patterns = _build_onet_patterns()
    normalized_skills = set()

    combined = " ".join(skill_lines).lower()
    combined = re.sub(r"\s+", " ", combined)

    for pattern, canonical in patterns:
        if canonical not in normalized_skills and pattern.search(combined):
            normalized_skills.add(canonical)

    return sorted(list(normalized_skills))


# def normalize_with_onet(skill_lines):
#     """
#     Accepts list of text blocks (resume skill section OR full JD text)
#     Returns canonical normalized skill list
#     """

#     normalized_skills = set()

#     for line in skill_lines:
#         line_lower = line.lower()

#         # Remove category labels safely
#         category_words = [
#             "programming languages",
#             "front-end technologies",
#             "backend technologies",
#             "back-end technologies",
#             "databases",
#             "tools",
#             "ai / ml",
#             "ai",
#             "ml"
#         ]

#         for word in category_words:
#             line_lower = line_lower.replace(word, "")

#         # Clean special characters
#         line_lower = re.sub(r"[•\-–]", " ", line_lower)
#         line_lower = re.sub(r"\s+", " ", line_lower)

#         # Iterate over ONET_SKILLS (word-boundary safe)
#         for key, canonical in ONET_SKILLS.items():

#             pattern = rf"\b{re.escape(key.lower())}\b"

#             if re.search(pattern, line_lower):
#                 normalized_skills.add(canonical)

#     return sorted(list(normalized_skills))


# ==========================================================
# CATEGORY MAPPING
# ==========================================================

def categorize_skills(skills):
    categorized = {}

    for category, skill_list in ONET_CATEGORIES.items():
        matched = [skill for skill in skills if skill in skill_list]
        if matched:
            categorized[category] = matched

    return categorized


_ROLE_SKILLS_HEADERS = {
    "core role skills", "industry essentials", "domain awareness",
}

_SKIP_HEADERS = {
    "role", "department",
}


def _split_skills(value: str) -> list:
    """Split comma-separated skills while keeping parenthesized groups intact.

    E.g. 'Cloud computing (e.g., AWS, GCP), Docker' -> ['Cloud computing (e.g., AWS, GCP)', 'Docker']
    """
    parts = []
    current = []
    depth = 0
    for ch in value:
        if ch == '(':
            depth += 1
            current.append(ch)
        elif ch == ')':
            depth = max(0, depth - 1)
            current.append(ch)
        elif ch == ',' and depth == 0:
            parts.append(''.join(current).strip())
            current = []
        else:
            current.append(ch)
    tail = ''.join(current).strip()
    if tail:
        parts.append(tail)
    return parts


def _decompose_skill(skill: str) -> list:
    """Break a compound AI-generated skill phrase into atomic, matchable tokens.

    The role-skills LLM often bundles multiple concepts into one phrase, which
    breaks exact/family matching and dilutes semantic-similarity scores against
    a resume's atomic skills. Splitting these back out fixes both.

    'Git & Collaborative Version Control' -> ['Git', 'Collaborative Version Control']
    'Node.js (TypeScript)'                -> ['Node.js', 'TypeScript']
    'Cloud computing (e.g., AWS, GCP)'    -> ['Cloud computing', 'AWS', 'GCP']
    """
    base = skill
    extra = []
    m = re.match(r"^(.*?)\s*\(([^)]+)\)\s*$", skill)
    if m:
        base = m.group(1).strip()
        inner = re.sub(r"^e\.?g\.?,?\s*", "", m.group(2), flags=re.IGNORECASE)
        extra = [t.strip() for t in inner.split(",") if t.strip()]

    tokens = [p.strip() for p in base.split(" & ") if p.strip()] + extra
    return tokens or [skill]


def parse_role_skills_text(jd_text: str) -> list:
    """
    Parse skills directly from the structured role-skills text sent by the frontend.
    Format: "Core Role Skills: React, Node.js, TypeScript\nIndustry Essentials: Git, ..."
    Returns the raw skill names instead of filtering through O*NET dictionary,
    decomposed into atomic tokens so downstream matching isn't defeated by
    compound AI phrasing (see _decompose_skill).
    """
    skills = []
    seen = set()

    for line in jd_text.split("\n"):
        line = line.strip()
        if not line or ":" not in line:
            continue

        label, _, value = line.partition(":")
        label_lower = label.strip().lower()
        value = value.strip()

        if not value:
            continue
        if label_lower in _SKIP_HEADERS:
            continue
        if label_lower not in _ROLE_SKILLS_HEADERS:
            continue

        for part in _split_skills(value):
            compound = part.strip()
            if not compound or len(compound) >= 80:
                continue
            for skill in _decompose_skill(compound):
                if skill and skill.lower() not in seen and len(skill) < 80:
                    skills.append(skill)
                    seen.add(skill.lower())

    return skills


def is_role_skills_format(jd_text: str) -> bool:
    """Check if the JD text is structured role-skills output from the /role-skills endpoint."""
    markers = ("Core Role Skills:", "Industry Essentials:", "Domain Awareness:", "Role:")
    count = sum(1 for m in markers if m in jd_text)
    return count >= 2


# ==========================================================
# MAIN PARSER FUNCTION
# ==========================================================

def extract_resume_data(file_path):

    # 1️⃣ Extract text
    if file_path.endswith(".pdf"):
        text = extract_text_from_pdf(file_path)
    elif file_path.endswith(".docx"):
        text = extract_text_from_docx(file_path)
    else:
        return {"error": "Unsupported file format"}

    # Guard: image-only PDFs and truly empty files return no extractable text.
    # Scoring an empty resume produces a misleading near-zero result; reject early.
    if len(text.strip()) < 50:
        return {
            "error": (
                "No readable text could be extracted from this file. "
                "If this is a scanned or image-based PDF, please upload "
                "a text-based PDF or DOCX instead."
            )
        }

    # 2️⃣ Extract structured sections
    sections = extract_sections(text)

    # 3️⃣ Normalize skills using O*NET taxonomy
    # Scan the skills section first; also scan projects and experience so
    # skills mentioned only in context (e.g. "Built API with FastAPI") are captured.
    all_content_lines = (
        sections["skills"] +
        sections["projects"] +
        sections["experience"]
    )
    cleaned_skills = normalize_with_onet(all_content_lines)

    # Fallback: if the section parser found nothing (header didn't match
    # \bskills\b — e.g. "Technical Proficiencies", "Core Competencies"),
    # scan the full resume text exactly as the JD path does.
    if not cleaned_skills:
        cleaned_skills = normalize_with_onet([text])

    # 4️⃣ Categorize skills
    categorized = categorize_skills(cleaned_skills)

    return {
        "raw_text_length": len(text),
        "_raw_text": text,
        "sections": sections,
        "cleaned_skills": cleaned_skills,
        "onet_categorized_skills": categorized
    }


# ==========================================================
# AI-POWERED SKILL EXTRACTION (supplements O*NET dictionary)
# ==========================================================

def extract_skills_with_ai(resume_text: str, onet_skills: list) -> list:
    """
    Use Qwen to extract skills from resume text that the O*NET dictionary missed.
    Returns a list of additional skill strings not already in onet_skills.
    """
    import json as _json
    from app.services.ai_gateway import ai_gateway
    import types

    already = set(s.lower() for s in onet_skills)
    snippet = resume_text[:3000]

    prompt = (
        "Extract technical skills from this resume. A skill is a transferable "
        "technology, language, framework, platform, or methodology — NOT a "
        "project name, feature, dataset, or description.\n\n"
        f"Resume text:\n{snippet}\n\n"
        "Return a JSON object with one key:\n"
        '{"skills": ["skill1", "skill2", "skill3"]}\n\n'
        "Rules:\n"
        "- Return the canonical/proper name (e.g. 'React' not 'reactjs')\n"
        "- Include skills from projects and experience sections too\n"
        "- Do NOT include: soft skills, job titles, company names, project names, "
        "app names, dataset names, feature descriptions, or generic phrases\n"
        "- Each skill should be max 3 words (e.g. 'Machine Learning', 'AWS', 'Docker')\n"
        "- Do NOT include duplicates or synonyms of the same skill\n"
        "- Return 10-25 skills\n"
        "Output ONLY the JSON object:"
    )

    config = types.SimpleNamespace(
        temperature=0.1,
        max_output_tokens=512,
        response_format="json",
    )

    try:
        result = ai_gateway.generate_content_sync(
            prompt=prompt,
            user_id="system",
            task_type="resume_skill_extraction",
            config=config,
        )

        if result.get("fallback") or result.get("error"):
            logger.warning("[AI_SKILL_EXTRACT] AI call failed: %s", result.get("error"))
            return []

        raw = result["text"]
        raw = re.sub(r"<think>.*?</think>", "", raw, flags=re.DOTALL).strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw, flags=re.MULTILINE)
        raw = re.sub(r"\s*```$", "", raw, flags=re.MULTILINE)

        try:
            parsed = _json.loads(raw)
        except _json.JSONDecodeError:
            match = re.search(r'(\{.*\})', raw, flags=re.DOTALL)
            if match:
                try:
                    from json_repair import repair_json
                    parsed = _json.loads(repair_json(match.group(1)))
                except Exception:
                    parsed = _json.loads(match.group(1))
            else:
                logger.warning("[AI_SKILL_EXTRACT] Could not parse JSON from AI response")
                return []

        ai_skills = parsed.get("skills", []) if isinstance(parsed, dict) else parsed
        if not isinstance(ai_skills, list):
            return []

        _JUNK_PATTERNS = re.compile(
            r'(?i)\b(app|application|project|dataset|system|tool|pipeline|cli)\b'
        )
        _SYNONYM_MAP = {
            "nlp": "Natural Language Processing",
            "natural language processing (nlp)": "Natural Language Processing",
            "oop": "Object-Oriented Programming",
            "ml": "Machine Learning",
            "ai": "Artificial Intelligence",
            "js": "JavaScript",
            "ts": "TypeScript",
            "k8s": "Kubernetes",
            "vs code": "Visual Studio Code",
            "visual studio": "Visual Studio Code",
            "agile development": "Agile Methodologies",
            "agile": "Agile Methodologies",
            "apis": "RESTful APIs",
            "rest api": "RESTful APIs",
            "rest apis": "RESTful APIs",
            "hugging face transformers": "Hugging Face",
        }

        new_skills = []
        for s in ai_skills:
            s = str(s).strip()
            if not s or len(s) > 40:
                continue
            if len(s.split()) > 4:
                continue
            if _JUNK_PATTERNS.search(s):
                continue
            canonical = _SYNONYM_MAP.get(s.lower(), s)
            if canonical.lower() not in already:
                new_skills.append(canonical)
                already.add(canonical.lower())

        logger.info(
            "[AI_SKILL_EXTRACT] onet=%d ai_new=%d total=%d skills=%s",
            len(onet_skills), len(new_skills), len(onet_skills) + len(new_skills), new_skills,
        )
        return new_skills

    except Exception as e:
        logger.error("[AI_SKILL_EXTRACT] Exception: %s", e)
        return []

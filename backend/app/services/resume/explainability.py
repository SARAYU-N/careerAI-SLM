import logging
from app.services.resume.onet_skills import ONET_SKILLS

logger = logging.getLogger(__name__)

# ─── Soft skill canonical names ───────────────────────────────────────────────
# These must NOT appear in technical scoring or technical learning roadmaps.
# They are stored in soft_skill_gaps and receive optional light-touch suggestions.

SOFT_SKILLS: frozenset = frozenset({
    # People & communication
    "Communication",
    "Leadership",
    "Teamwork",
    "Problem Solving",
    "Time Management",
    "Adaptability",
    "Creativity",
    "Emotional Intelligence",
    "Negotiation",
    # Business / management
    "Stakeholder Management",
    "Project Management",
    "Agile Methodologies",
    "Scrum",
    "Product Management",
    "Business Analysis",
    "Strategic Planning",
    # HR
    "Recruitment",
    "Employee Relations",
    "Onboarding",
})


def separate_soft_skills(skills: list) -> tuple:
    """
    Split a skill list into (technical_skills, soft_skills).
    Soft skills are removed from technical scoring and gap analysis.
    """
    technical = [s for s in skills if s not in SOFT_SKILLS]
    soft      = [s for s in skills if s in SOFT_SKILLS]
    if soft:
        logger.info("[SOFT_SKILLS_SEPARATED] count=%d skills=%s", len(soft), soft)
    return technical, soft


_CRITICAL_KEYWORDS = {
    "python", "java", "javascript", "typescript", "c++", "c#", "go", "rust",
    "kotlin", "swift", "scala", "ruby", "r", "php",
    "aws", "azure", "gcp", "google cloud", "amazon web services", "microsoft azure",
    "kubernetes", "docker", "terraform", "cloud",
    "react", "angular", "vue", "node.js", "next.js", "svelte",
    "machine learning", "deep learning", "tensorflow", "pytorch",
    "sql", "postgresql", "mysql", "mongodb", "redis",
    "system design", "data structures", "algorithms",
    "fastapi", "django", "flask", "spring boot", "express",
    "graphql", "rest",
}

_MODERATE_KEYWORDS = {
    "git", "ci/cd", "jenkins", "github actions",
    "linux", "shell", "devops",
    "tailwind", "bootstrap", "css", "html",
    "jest", "selenium", "cypress", "testing",
    "elasticsearch", "kafka", "rabbitmq",
    "power bi", "tableau", "data visualization",
    "agile", "scrum", "jira",
    "prompt engineering", "langchain",
}


def _infer_severity(skill: str) -> str:
    """Classify a skill's severity using O*NET category first, then keyword matching."""
    category = ONET_SKILLS.get(skill, {}).get("category", "")

    if category in {"Programming", "Cloud Computing", "Machine Learning",
                     "Data Science", "Web Development", "Database", "DevOps"}:
        return "critical"
    if category:
        return "optional"

    skill_lower = skill.lower()
    for kw in _CRITICAL_KEYWORDS:
        if kw in skill_lower or skill_lower in kw:
            return "critical"
    for kw in _MODERATE_KEYWORDS:
        if kw in skill_lower or skill_lower in kw:
            return "moderate"

    return "moderate"


def classify_missing_skills(missing_skills: list) -> dict:
    """
    Classify missing skills by severity.

    Soft skills are stored in 'soft_skill_gaps' and excluded from
    critical / moderate / optional buckets so they do not dilute
    technical scoring.

    Works with both O*NET canonical skills and free-form AI-extracted skills.
    """
    tech_missing, soft_missing = separate_soft_skills(missing_skills)

    critical = []
    moderate = []
    optional = []

    for skill in tech_missing:
        severity = _infer_severity(skill)
        if severity == "critical":
            critical.append(skill)
        elif severity == "moderate":
            moderate.append(skill)
        else:
            optional.append(skill)

    logger.info(
        "[GAP_CLASSIFICATION] critical=%d moderate=%d optional=%d soft=%d",
        len(critical), len(moderate), len(optional), len(soft_missing),
    )

    return {
        "critical_missing": critical,
        "moderate_missing": moderate,
        "optional_missing": optional,
        "soft_skill_gaps":  soft_missing,
    }


def generate_score_breakdown(
    skill_score: float,
    category_score: float,
    tfidf_score: float,
    semantic_score: float,
    experience_relevance: float = 0.0,
) -> dict:
    return {
        "skill_overlap_percent":        round(skill_score * 100, 2),
        "experience_relevance_percent": round(experience_relevance * 100, 2),
        "semantic_similarity_percent":  round(semantic_score * 100, 2),
        "tfidf_similarity_percent":     round(tfidf_score * 100, 2),
        "category_overlap_percent":     round(category_score * 100, 2),
    }


def generate_explanation(
    final_score: float,
    matched: list,
    critical_missing: list,
) -> str:
    if final_score >= 70:
        level = "Strong Match"
    elif final_score >= 45:
        level = "Moderate Match"
    else:
        level = "Low Match"

    return (
        f"Overall Assessment: {level}. "
        f"You matched {len(matched)} required skills. "
        f"There are {len(critical_missing)} critical skills missing, "
        f"primarily in high-impact domains such as programming or cloud technologies. "
        f"Addressing these gaps will significantly improve your readiness score."
    )

"""
Skill matching engine with 4-tier partial credit.

Tier 1 – Exact match       credit = 1.00   "Python" ↔ "Python"
Tier 2 – Family match      credit = 0.90   "Jenkins" ↔ "CI/CD"   (same SKILL_FAMILY)
Tier 3 – Category match    credit = 0.60   "DynamoDB" ↔ "Redis"  (same ONET category, whitelisted)
Tier 4 – Semantic match    credit = sim * SEMANTIC_CREDIT_SCALE  (sentence-transformer similarity)
Gap    – No credit         credit = 0.00
"""

import logging
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sentence_transformers import SentenceTransformer
import numpy as np

from app.services.resume.skill_taxonomy import (
    get_families,
    CATEGORY_MATCH_WHITELIST,
    EXACT_CREDIT,
    FAMILY_CREDIT,
    CATEGORY_CREDIT,
    SEMANTIC_CREDIT_SCALE,
    SEMANTIC_THRESHOLD,
)
from app.services.resume.onet_skills import ONET_SKILLS

logger = logging.getLogger(__name__)

_model = None
_model_name = "all-MiniLM-L6-v2"


def _get_model():
    global _model
    if _model is None:
        _model = SentenceTransformer(_model_name)
    return _model


# ─── Basic similarity helpers (kept for backward compat) ──────────────────────

def skill_overlap_score(resume_skills: list, jd_skills: list) -> float:
    """Pure binary Jaccard-style overlap. Superseded by smart_match() weighted score."""
    resume_set = set(resume_skills)
    jd_set = set(jd_skills)
    if not jd_set:
        return 0.0
    return len(resume_set & jd_set) / len(jd_set)


def category_overlap_score(resume_categories: dict, jd_categories: dict) -> float:
    """Category-key overlap ratio (used as one weight in compute_final_score)."""
    resume_cat = set(resume_categories.keys())
    jd_cat = set(jd_categories.keys())
    if not jd_cat:
        return 0.0
    return len(resume_cat & jd_cat) / len(jd_cat)


def tfidf_similarity(resume_text: str, jd_text: str) -> float:
    vectorizer = TfidfVectorizer(stop_words="english")
    vectors = vectorizer.fit_transform([resume_text, jd_text])
    return float(cosine_similarity(vectors[0:1], vectors[1:2])[0][0])


def semantic_similarity(resume_text: str, jd_text: str) -> float:
    embs = _get_model().encode([resume_text, jd_text])
    dot = np.dot(embs[0], embs[1])
    norms = np.linalg.norm(embs[0]) * np.linalg.norm(embs[1])
    return float(dot / (norms + 1e-8))


def compute_final_score(
    skill_score: float,
    category_score: float,
    tfidf_score: float,
    semantic_score: float,
    experience_relevance: float = 0.0,
) -> float:
    """
    Weighted final score (0-100).

    Weights
    -------
    Skill match (exact+family+category+semantic)   50%
    Experience / project relevance                 20%
    Full-text semantic similarity                  15%
    TF-IDF similarity                              10%
    O*NET category overlap                          5%
    """
    final = (
        0.50 * max(0.0, min(1.0, skill_score))
        + 0.20 * max(0.0, min(1.0, experience_relevance))
        + 0.15 * max(0.0, min(1.0, semantic_score))
        + 0.10 * max(0.0, min(1.0, tfidf_score))
        + 0.05 * max(0.0, min(1.0, category_score))
    )
    return round(max(0.0, min(100.0, final * 100)), 2)


def extract_jd_responsibilities(jd_text: str) -> str:
    """
    Extract the responsibilities/requirements section from a JD.
    Falls back to the first 2 000 chars of full text if no header is found.
    """
    import re as _re
    header_re = _re.compile(
        r"(responsibilities|requirements|what you.?ll do|key responsibilities|"
        r"role overview|job duties|duties|qualifications|your role)",
        _re.IGNORECASE,
    )
    lines = jd_text.split("\n")
    collected: list = []
    in_section = False
    stop_re = _re.compile(
        r"(about us|benefits|perks|compensation|salary|who we are|our company|equal opportunity)",
        _re.IGNORECASE,
    )
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        if header_re.search(stripped):
            in_section = True
            continue
        if in_section:
            if stop_re.search(stripped) and len(collected) > 5:
                break
            collected.append(stripped)
            if len(collected) >= 60:
                break
    return "\n".join(collected) if collected else jd_text[:2000]


def experience_relevance_score(resume_exp_text: str, jd_resp_text: str) -> float:
    """
    Cosine similarity between resume experience/projects text and JD responsibilities.
    Uses local sentence-transformer embeddings. Returns float in [0.0, 1.0].
    """
    if not resume_exp_text.strip() or not jd_resp_text.strip():
        return 0.0
    embs = _get_model().encode(
        [resume_exp_text[:2000], jd_resp_text[:2000]],
        convert_to_numpy=True,
        normalize_embeddings=True,
    )
    sim = float(np.dot(embs[0], embs[1]))
    return round(max(0.0, min(1.0, sim)), 4)


# ─── Smart 4-tier matcher ─────────────────────────────────────────────────────

def smart_match(
    resume_skills: list,
    jd_skills: list,
    resume_text: str,
    jd_text: str,
) -> dict:
    """
    Multi-tier skill matching.

    Returns
    -------
    {
      "exact_matches"     : List[str]        JD skills with an exact resume match
      "family_matches"    : List[dict]        {jd_skill, resume_skill, family, credit}
      "category_matches"  : List[dict]        {jd_skill, resume_skill, category, credit}
      "semantic_matches"  : List[dict]        {jd_skill, resume_skill, similarity, credit}
      "gaps"              : List[str]         JD skills with NO match at any tier
      "weighted_skill_score" : float          Partial-credit score 0-1
      "tfidf_score"          : float
      "semantic_score"       : float          Full-text semantic similarity
      "category_coverage"    : dict
      "uncovered_categories" : List[str]
      "debug"                : dict
    }
    """
    exact_resume = set(resume_skills)
    exact_resume_lower = {s.lower(): s for s in resume_skills}

    # Pre-compute ONET category for each skill
    def _cat(skill: str) -> str:
        return ONET_SKILLS.get(skill, {}).get("category", "")

    resume_skill_cats = {s: _cat(s) for s in resume_skills}
    jd_skill_cats     = {s: _cat(s) for s in jd_skills}

    exact_matches:    list = []
    family_matches:   list = []
    category_matches: list = []
    pending_semantic: list = []

    for jd_skill in jd_skills:
        # ── Tier 1: Exact (case-insensitive) ────────────────────────────
        if jd_skill in exact_resume or jd_skill.lower() in exact_resume_lower:
            exact_matches.append(jd_skill)
            continue

        # ── Tier 2: Family / canonical group ────────────────────────────
        jd_fams = get_families(jd_skill)
        best_family: dict | None = None
        if jd_fams:
            for r_skill in resume_skills:
                shared = jd_fams & get_families(r_skill)
                if shared:
                    best_family = {
                        "jd_skill":     jd_skill,
                        "resume_skill": r_skill,
                        "family":       next(iter(sorted(shared))),
                        "credit":       FAMILY_CREDIT,
                    }
                    break

        if best_family:
            family_matches.append(best_family)
            continue

        # ── Tier 3: Same ONET category (whitelisted only) ────────────────
        jd_cat = jd_skill_cats.get(jd_skill, "")
        cat_matched = False
        if jd_cat and jd_cat in CATEGORY_MATCH_WHITELIST:
            for r_skill in resume_skills:
                if resume_skill_cats.get(r_skill) == jd_cat:
                    category_matches.append({
                        "jd_skill":     jd_skill,
                        "resume_skill": r_skill,
                        "category":     jd_cat,
                        "credit":       CATEGORY_CREDIT,
                    })
                    cat_matched = True
                    break

        if not cat_matched:
            pending_semantic.append(jd_skill)

    # ── Tier 4: Semantic similarity ──────────────────────────────────────
    semantic_matches: list = []
    gaps:             list = []

    if pending_semantic and resume_skills:
        res_embs = _get_model().encode(
            resume_skills, convert_to_numpy=True, normalize_embeddings=True
        )
        jd_embs = _get_model().encode(
            pending_semantic, convert_to_numpy=True, normalize_embeddings=True
        )
        sim_matrix = jd_embs @ res_embs.T  # shape: (|pending|, |resume|)

        for i, jd_skill in enumerate(pending_semantic):
            best_idx = int(np.argmax(sim_matrix[i]))
            best_sim = float(sim_matrix[i][best_idx])
            if best_sim >= SEMANTIC_THRESHOLD:
                credit = round(best_sim * SEMANTIC_CREDIT_SCALE, 3)
                semantic_matches.append({
                    "jd_skill":     jd_skill,
                    "resume_skill": resume_skills[best_idx],
                    "similarity":   round(best_sim, 3),
                    "credit":       credit,
                })
            else:
                gaps.append(jd_skill)
    else:
        gaps.extend(pending_semantic)

    # ── Weighted skill score ──────────────────────────────────────────────
    n = len(jd_skills)
    if n:
        total_credit = (
            len(exact_matches) * EXACT_CREDIT
            + sum(m["credit"] for m in family_matches)
            + sum(m["credit"] for m in category_matches)
            + sum(m["credit"] for m in semantic_matches)
        )
        weighted_skill_score = total_credit / n
    else:
        weighted_skill_score = 0.0

    # ── Full-text similarity scores ───────────────────────────────────────
    t_score = tfidf_similarity(resume_text, jd_text)
    s_score = semantic_similarity(resume_text, jd_text)

    # ── Category-level coverage ───────────────────────────────────────────
    # Derive directly from ONET_SKILLS categories (richer than ONET_CATEGORIES file)
    all_jd_cats: dict = {}
    for skill in jd_skills:
        cat = jd_skill_cats.get(skill, "Other")
        all_jd_cats.setdefault(cat, []).append(skill)

    category_coverage: dict = {}
    uncovered_categories: list = []
    for cat, cat_jd_skills in all_jd_cats.items():
        cat_resume_skills = [s for s in resume_skills if resume_skill_cats.get(s) == cat]
        if cat_resume_skills:
            category_coverage[cat] = {
                "jd_skills":     cat_jd_skills,
                "resume_skills": cat_resume_skills,
                "coverage":      round(len(cat_resume_skills) / len(cat_jd_skills), 2),
            }
        else:
            uncovered_categories.append(cat)

    # ── Debug payload ─────────────────────────────────────────────────────
    debug = {
        "CANONICAL_RESUME_SKILLS": sorted(resume_skills),
        "CANONICAL_JD_SKILLS":     sorted(jd_skills),
        "EXACT_MATCHES":    sorted(exact_matches),
        "FAMILY_MATCHES":   sorted(m["jd_skill"] for m in family_matches),
        "CATEGORY_MATCHES": sorted(m["jd_skill"] for m in category_matches),
        "SEMANTIC_MATCHES": sorted(m["jd_skill"] for m in semantic_matches),
        "GAPS":             sorted(gaps),
        "FINAL_MATCH_BREAKDOWN": {
            "exact":                 len(exact_matches),
            "family":                len(family_matches),
            "category":              len(category_matches),
            "semantic":              len(semantic_matches),
            "gap":                   len(gaps),
            "total_jd_skills":       n,
            "weighted_skill_score":  round(weighted_skill_score, 4),
            "tfidf_score":           round(t_score, 4),
            "full_text_semantic":    round(s_score, 4),
        },
    }

    return {
        "exact_matches":         exact_matches,
        "family_matches":        family_matches,
        "category_matches":      category_matches,
        "semantic_matches":      semantic_matches,
        "gaps":                  gaps,
        "weighted_skill_score":  round(weighted_skill_score, 4),
        "tfidf_score":           round(t_score, 4),
        "semantic_score":        round(s_score, 4),
        "category_coverage":     category_coverage,
        "uncovered_categories":  uncovered_categories,
        "debug":                 debug,
    }


# ── Legacy helpers (kept for backward compat) ─────────────────────────────────

def semantic_skill_match(resume_skills: list, jd_skills: list, threshold: float = SEMANTIC_THRESHOLD):
    """
    Thin wrapper used by older code paths.
    Prefer smart_match() for new code.
    """
    result = smart_match(resume_skills, jd_skills, " ".join(resume_skills), " ".join(jd_skills))
    soft = result["family_matches"] + result["category_matches"] + result["semantic_matches"]
    truly_missing = result["gaps"]
    return soft, truly_missing


def category_skill_overlap(resume_categories: dict, jd_categories: dict):
    """Legacy helper — returns (covered_dict, uncovered_list)."""
    covered = {}
    gaps = []
    for cat, jd_cat_skills in jd_categories.items():
        resume_cat_skills = resume_categories.get(cat, [])
        if resume_cat_skills:
            covered[cat] = {
                "jd_skills":     jd_cat_skills,
                "resume_skills": resume_cat_skills,
                "coverage":      round(len(resume_cat_skills) / len(jd_cat_skills), 2)
                                 if jd_cat_skills else 0,
            }
        else:
            gaps.append(cat)
    return covered, gaps

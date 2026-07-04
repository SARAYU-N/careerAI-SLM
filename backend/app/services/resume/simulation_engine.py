def get_skill_priority_weight(skill, critical, moderate, optional):
    if skill in critical:
        return 3
    elif skill in moderate:
        return 2
    else:
        return 1


def get_impact_level(weight):
    if weight == 3:
        return "High"
    elif weight == 2:
        return "Medium"
    else:
        return "Low"


def simulate_skill_improvement(
    resume_skills,
    jd_skills,
    category_overlap,
    tfidf_score,
    semantic_score,
    missing_skills,
    critical_missing,
    moderate_missing,
    optional_missing,
    current_final_score: float = None,
):
    """
    Project how the readiness score would increase if each missing skill were learned.

    current_final_score (0-100) must be pre-computed by the caller using
    compute_final_score() so this function has no dependency on the old
    binary calculate_weighted_skill_score().
    """
    simulations = []

    if current_final_score is None:
        # Fallback: approximate from provided component scores
        current_final_score = (
            0.4 * (len(set(resume_skills) & set(jd_skills)) / max(len(jd_skills), 1))
            + 0.2 * category_overlap
            + 0.2 * tfidf_score
            + 0.2 * semantic_score
        ) * 100

    remaining_gap = max(0, 100 - current_final_score)

    skill_weights = {}
    total_weight = 0

    for skill in missing_skills:
        weight = get_skill_priority_weight(
            skill, critical_missing, moderate_missing, optional_missing
        )
        skill_weights[skill] = weight
        total_weight += weight

    total_allocated = 0

    for i, skill in enumerate(missing_skills):
        weight = skill_weights[skill]

        if i == len(missing_skills) - 1:
            contribution = remaining_gap - total_allocated
        else:
            contribution = (weight / total_weight) * remaining_gap if total_weight else 0
            total_allocated += contribution

        projected_score = current_final_score + contribution

        simulations.append({
            "skill_if_learned": skill,
            "priority_weight":  weight,
            "projected_score":  float(round(projected_score, 2)),
            "score_increase":   float(round(contribution, 2)),
            "impact_level":     get_impact_level(weight),
        })

    return sorted(simulations, key=lambda x: x["score_increase"], reverse=True)

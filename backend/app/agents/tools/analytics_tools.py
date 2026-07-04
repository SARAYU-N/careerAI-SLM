from typing import Any, Dict, List
from app.agents.tools.base import ToolDefinition
from app.repositories.employee_repository import EmployeeRepository
from app.repositories.interview_repository import InterviewRepository
from app.repositories.department_repository import DepartmentRepository
from app.core.database import get_db


async def get_analytics(manager_id: str = "", department_id: str = "") -> Dict[str, Any]:
    db = get_db()
    emp_repo = EmployeeRepository(db)
    int_repo = InterviewRepository(db)

    if manager_id:
        employees = await emp_repo.find_by_manager(manager_id)
    elif department_id:
        employees = await emp_repo.get_department_roster(department_id)
    else:
        employees = await emp_repo.search(limit=100)

    user_ids = [e["_id"] for e in employees]
    total_employees = len(employees)

    # Aggregate skill frequencies
    skill_freq: Dict[str, int] = {}
    for emp in employees:
        for skill in emp.get("skills", []):
            skill_freq[skill] = skill_freq.get(skill, 0) + 1

    top_skills = sorted(skill_freq.items(), key=lambda x: x[1], reverse=True)[:10]

    # Interview completion stats
    interview_data = await int_repo.get_team_interviews(user_ids, limit=200)
    avg_score = 0.0
    if interview_data:
        scores = [
            s.get("report", {}).get("overall_score", 0)
            for s in interview_data
            if s.get("report", {}).get("overall_score") is not None
        ]
        avg_score = round(sum(scores) / len(scores), 1) if scores else 0.0

    return {
        "success": True,
        "total_employees": total_employees,
        "interviews_completed": len(interview_data),
        "avg_interview_score": avg_score,
        "top_skills": [{"skill": s, "count": c} for s, c in top_skills],
    }


async def generate_team_report(manager_id: str) -> Dict[str, Any]:
    db = get_db()
    emp_repo = EmployeeRepository(db)
    int_repo = InterviewRepository(db)
    dept_repo = DepartmentRepository(db)

    employees = await emp_repo.find_by_manager(manager_id)
    if not employees:
        return {"success": False, "error": "No team members found for this manager"}

    user_ids = [e["_id"] for e in employees]
    dept_ids = list({e.get("department_id", "") for e in employees if e.get("department_id")})

    # Per-member skill gaps
    member_reports = []
    for emp in employees:
        gaps = await int_repo.compute_skill_gaps(emp["_id"])
        member_reports.append(
            {
                "name": emp.get("full_name", "Unknown"),
                "email": emp.get("email", ""),
                "skills": emp.get("skills", []),
                "skill_gaps": gaps.get("skill_gaps", [])[:3],
                "strengths": gaps.get("strengths", [])[:3],
            }
        )

    # Department info
    dept_names = []
    for did in dept_ids:
        dept = await dept_repo.get_by_id(did)
        if dept:
            dept_names.append(dept.get("name", "Unknown"))

    return {
        "success": True,
        "report_type": "team_report",
        "team_size": len(employees),
        "departments": dept_names,
        "members": member_reports,
        "generated_at": str(__import__("datetime").datetime.utcnow()),
    }


# ── Tool definitions ───────────────────────────────────────────────────────────

GET_ANALYTICS_TOOL = ToolDefinition(
    name="get_analytics",
    description=(
        "Get performance analytics for a team or department: employee count, "
        "average interview score, top skills. Pass manager_id for a manager's team "
        "or department_id for a department."
    ),
    parameters={
        "type": "object",
        "properties": {
            "manager_id": {"type": "string", "description": "Manager ObjectId (optional)"},
            "department_id": {"type": "string", "description": "Department ObjectId (optional)"},
        },
        "required": [],
    },
    handler=lambda **kw: get_analytics(**kw),
    allowed_roles={"admin", "manager"},
    requires_confirmation=False,
    risk_level="low",
)

GENERATE_TEAM_REPORT_TOOL = ToolDefinition(
    name="generate_team_report",
    description=(
        "Generate a comprehensive team report for a manager including each member's "
        "skills, top 3 skill gaps, and top 3 strengths."
    ),
    parameters={
        "type": "object",
        "properties": {
            "manager_id": {
                "type": "string",
                "description": "Manager ObjectId whose team to report on",
            },
        },
        "required": ["manager_id"],
    },
    handler=lambda **kw: generate_team_report(**kw),
    allowed_roles={"admin", "manager"},
    requires_confirmation=False,
    risk_level="low",
)

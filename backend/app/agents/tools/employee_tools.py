from typing import Any, Dict, Optional
from app.agents.tools.base import ToolDefinition
from app.repositories.employee_repository import EmployeeRepository
from app.core.database import get_db


ROLE_DISPLAY = {
    "candidate": "Trainee",
    "manager": "Manager",
    "admin": "Admin",
}


async def _get_repo() -> EmployeeRepository:
    return EmployeeRepository(get_db())


async def _resolve_department(dept_id: Optional[str]) -> str:
    if not dept_id:
        return "Unassigned"
    try:
        from bson import ObjectId
        db = get_db()
        dept = await db["departments"].find_one({"_id": ObjectId(dept_id)}, {"name": 1})
        return dept["name"] if dept else "Unknown"
    except Exception:
        return "Unknown"


def _enrich_employee(emp: Dict[str, Any], dept_name: str = "") -> Dict[str, Any]:
    """Add display-friendly fields to an employee dict."""
    emp["department_name"] = dept_name or emp.get("department_id", "Unassigned")
    raw_role = emp.get("role", "candidate")
    emp["display_role"] = ROLE_DISPLAY.get(raw_role, raw_role.title())
    skills = emp.get("extracted_skills") or emp.get("skills") or []
    emp["all_skills"] = skills
    emp["resume_score"] = None
    analysis = emp.get("latest_resume_analysis")
    if analysis and isinstance(analysis, dict):
        emp["resume_score"] = analysis.get("score")
    emp["profile_url"] = f"/admin/users/{emp.get('_id', '')}"
    return emp


async def get_employee(identifier: str = "", search_by: str = "id", **kwargs) -> Dict[str, Any]:
    value = identifier or kwargs.get("employee_id") or kwargs.get("value") or ""
    if not value:
        return {"success": False, "error": "No employee identifier provided"}

    repo = await _get_repo()
    if search_by == "email":
        emp = await repo.find_by_email(value)
    elif search_by == "name":
        results = await repo.find_by_name(value)
        if not results:
            return {"success": False, "error": f"No employee found with name '{value}'"}
        if len(results) > 1:
            enriched = []
            for r in results:
                dept_name = await _resolve_department(r.get("department_id"))
                enriched.append(_enrich_employee(r, dept_name))
            return {
                "success": True,
                "multiple_matches": True,
                "count": len(enriched),
                "employees": enriched,
                "message": f"Found {len(enriched)} employees matching '{value}'. Please be more specific.",
            }
        emp = results[0]
    else:
        emp = await repo.find_by_id(value)

    if not emp:
        return {"success": False, "error": f"Employee '{value}' not found"}

    dept_name = await _resolve_department(emp.get("department_id"))
    emp = _enrich_employee(emp, dept_name)
    return {"success": True, "employee": emp}


async def search_employees(
    query: str = "",
    department_id: str = "",
    manager_id: str = "",
    role: str = "",
    limit: int = 10,
) -> Dict[str, Any]:
    repo = await _get_repo()
    employees = await repo.search(
        query=query,
        department_id=department_id or None,
        manager_id=manager_id or None,
        role=role or None,
        limit=min(limit, 50),
    )
    enriched = []
    for emp in employees:
        dept_name = await _resolve_department(emp.get("department_id"))
        enriched.append(_enrich_employee(emp, dept_name))
    return {"success": True, "count": len(enriched), "employees": enriched}


async def update_employee(employee_id: str, update_fields: Dict[str, Any]) -> Dict[str, Any]:
    """Execute the actual update — called only AFTER confirmation."""
    repo = await _get_repo()
    old_values = await repo.get_old_values(employee_id, list(update_fields.keys()))
    updated = await repo.update(employee_id, update_fields)
    if not updated:
        return {"success": False, "error": f"Failed to update employee '{employee_id}'"}
    return {
        "success": True,
        "employee": updated,
        "old_values": old_values,
        "new_values": update_fields,
    }


# ── Tool definitions ───────────────────────────────────────────────────────────

GET_EMPLOYEE_TOOL = ToolDefinition(
    name="get_employee",
    description=(
        "Retrieve detailed profile information for a specific employee. "
        "Pass the employee's name, email, or ID in 'identifier' and set 'search_by' accordingly."
    ),
    parameters={
        "type": "object",
        "properties": {
            "identifier": {
                "type": "string",
                "description": "The employee's name, email address, or ObjectId string — must be a non-empty string",
            },
            "search_by": {
                "type": "string",
                "enum": ["id", "email", "name"],
                "description": "How to look up the employee: 'name' for full name search, 'email' for email, 'id' for ObjectId",
            },
        },
        "required": ["identifier", "search_by"],
    },
    handler=lambda **kw: get_employee(**kw),
    allowed_roles={"admin", "manager"},
    requires_confirmation=False,
    risk_level="low",
)

SEARCH_EMPLOYEES_TOOL = ToolDefinition(
    name="search_employees",
    description=(
        "Search for employees using a text query and optional filters "
        "(department, manager, role). Returns a list of matching employees."
    ),
    parameters={
        "type": "object",
        "properties": {
            "query": {"type": "string", "description": "Name, email, or employee ID substring"},
            "department_id": {"type": "string", "description": "Filter by department ObjectId"},
            "manager_id": {"type": "string", "description": "Filter by manager ObjectId"},
            "role": {"type": "string", "description": "Filter by user role (candidate, manager, etc.)"},
            "limit": {"type": "integer", "description": "Max results to return (max 50)", "default": 10},
        },
        "required": [],
    },
    handler=lambda **kw: search_employees(**kw),
    allowed_roles={"admin", "manager"},
    requires_confirmation=False,
    risk_level="low",
)

UPDATE_EMPLOYEE_TOOL = ToolDefinition(
    name="update_employee",
    description=(
        "Update one or more profile fields for an employee. "
        "Requires explicit user confirmation before executing. "
        "Allowed fields for managers: full_name, department_id, skills. "
        "Admins may also update: email, role, manager_id, is_active, employee_id."
    ),
    parameters={
        "type": "object",
        "properties": {
            "employee_id": {
                "type": "string",
                "description": "The employee's ObjectId",
            },
            "update_fields": {
                "type": "object",
                "description": "Key-value pairs of fields to update",
            },
        },
        "required": ["employee_id", "update_fields"],
    },
    handler=lambda employee_id="", update_fields=None, **kw: update_employee(employee_id, update_fields or {}),
    allowed_roles={"admin", "manager"},
    requires_confirmation=True,
    risk_level="medium",
)

from typing import Any, Dict
from app.agents.tools.base import ToolDefinition
from app.repositories.department_repository import DepartmentRepository
from app.core.database import get_db


async def _get_repo() -> DepartmentRepository:
    return DepartmentRepository(get_db())


async def get_all_departments() -> Dict[str, Any]:
    repo = await _get_repo()
    departments = await repo.get_all_with_headcount()
    return {"success": True, "count": len(departments), "departments": departments}


async def get_department_metrics(department_id: str) -> Dict[str, Any]:
    repo = await _get_repo()
    # Try by ID first, fall back to name search
    dept = await repo.get_by_id(department_id)
    if not dept:
        dept = await repo.get_by_name(department_id)
    if not dept:
        return {"success": False, "error": f"Department '{department_id}' not found"}

    metrics = await repo.get_metrics(dept["_id"])
    return {"success": True, **metrics}


async def create_department(name: str, description: str, created_by: str) -> Dict[str, Any]:
    repo = await _get_repo()
    existing = await repo.get_by_name(name)
    if existing:
        return {"success": False, "error": f"Department '{name}' already exists"}
    dept = await repo.create(name, description, created_by)
    return {"success": True, "department": dept}


async def update_department(department_id: str, update_fields: Dict[str, Any]) -> Dict[str, Any]:
    repo = await _get_repo()
    updated = await repo.update(department_id, update_fields)
    if not updated:
        return {"success": False, "error": f"Department '{department_id}' not found or update failed"}
    return {"success": True, "department": updated}


# ── Tool definitions ───────────────────────────────────────────────────────────

GET_ALL_DEPARTMENTS_TOOL = ToolDefinition(
    name="get_all_departments",
    description="List all active departments with their names, descriptions, and employee headcounts.",
    parameters={"type": "object", "properties": {}, "required": []},
    handler=lambda **_: get_all_departments(),
    allowed_roles={"admin", "manager"},
    requires_confirmation=False,
    risk_level="low",
)

GET_DEPARTMENT_METRICS_TOOL = ToolDefinition(
    name="get_department_metrics",
    description=(
        "Get detailed metrics for a specific department: headcount, role distribution, "
        "and employee roster. Accepts department ObjectId or department name."
    ),
    parameters={
        "type": "object",
        "properties": {
            "department_id": {
                "type": "string",
                "description": "Department ObjectId or department name",
            },
        },
        "required": ["department_id"],
    },
    handler=lambda **kw: get_department_metrics(**kw),
    allowed_roles={"admin", "manager"},
    requires_confirmation=False,
    risk_level="low",
)

CREATE_DEPARTMENT_TOOL = ToolDefinition(
    name="create_department",
    description="Create a new department (admin only). Requires confirmation.",
    parameters={
        "type": "object",
        "properties": {
            "name": {"type": "string", "description": "Department name"},
            "description": {"type": "string", "description": "Department description"},
            "created_by": {"type": "string", "description": "Actor user ID"},
        },
        "required": ["name", "description", "created_by"],
    },
    handler=lambda **kw: create_department(**kw),
    allowed_roles={"admin"},
    requires_confirmation=True,
    risk_level="low",
)

UPDATE_DEPARTMENT_TOOL = ToolDefinition(
    name="update_department",
    description="Update an existing department's name or description. Requires confirmation.",
    parameters={
        "type": "object",
        "properties": {
            "department_id": {"type": "string", "description": "Department ObjectId"},
            "update_fields": {"type": "object", "description": "Fields to update"},
        },
        "required": ["department_id", "update_fields"],
    },
    handler=lambda **kw: update_department(**kw),
    allowed_roles={"admin"},
    requires_confirmation=True,
    risk_level="low",
)

from typing import Any, Dict
from datetime import datetime
from app.agents.tools.base import ToolDefinition
from app.core.database import get_db
from app.core.security import hash_password
import logging

logger = logging.getLogger(__name__)


async def get_all_users(role_filter: str = "", limit: int = 50) -> Dict[str, Any]:
    db = get_db()
    filt: Dict[str, Any] = {}
    if role_filter:
        filt["role"] = role_filter

    cursor = db["users"].find(filt, {"password_hash": 0}).limit(min(limit, 200))
    users = []
    async for doc in cursor:
        doc["_id"] = str(doc["_id"])
        users.append(doc)

    return {"success": True, "count": len(users), "users": users}


async def create_user(
    email: str,
    full_name: str,
    role: str,
    password: str,
    department_id: str = "",
    manager_id: str = "",
) -> Dict[str, Any]:
    db = get_db()
    existing = await db["users"].find_one({"email": email})
    if existing:
        return {"success": False, "error": f"User with email '{email}' already exists"}

    doc: Dict[str, Any] = {
        "email": email,
        "full_name": full_name,
        "role": role,
        "password_hash": hash_password(password),
        "is_active": True,
        "is_verified": False,
        "created_at": datetime.utcnow(),
        "updated_at": datetime.utcnow(),
    }
    if department_id:
        doc["department_id"] = department_id
    if manager_id:
        doc["manager_id"] = manager_id

    result = await db["users"].insert_one(doc)
    doc.pop("password_hash")
    doc["_id"] = str(result.inserted_id)

    return {"success": True, "user": doc}


async def update_user_role(user_id: str, new_role: str) -> Dict[str, Any]:
    from bson import ObjectId
    db = get_db()
    valid_roles = {"admin", "manager", "candidate", "recruiter", "mentor"}
    if new_role not in valid_roles:
        return {"success": False, "error": f"Invalid role '{new_role}'. Must be one of: {valid_roles}"}

    try:
        result = await db["users"].find_one_and_update(
            {"_id": ObjectId(user_id)},
            {"$set": {"role": new_role, "updated_at": datetime.utcnow()}},
            return_document=True,
        )
    except Exception:
        return {"success": False, "error": "Invalid user ID"}

    if not result:
        return {"success": False, "error": f"User '{user_id}' not found"}

    result["_id"] = str(result["_id"])
    result.pop("password_hash", None)
    return {"success": True, "user": result}


async def assign_manager(employee_id: str, manager_id: str) -> Dict[str, Any]:
    from bson import ObjectId
    db = get_db()
    try:
        manager = await db["users"].find_one({"_id": ObjectId(manager_id), "role": "manager"})
        if not manager:
            return {"success": False, "error": f"Manager '{manager_id}' not found or not a manager"}

        result = await db["users"].find_one_and_update(
            {"_id": ObjectId(employee_id)},
            {"$set": {"manager_id": manager_id, "updated_at": datetime.utcnow()}},
            return_document=True,
        )
    except Exception:
        return {"success": False, "error": "Invalid employee or manager ID"}

    if not result:
        return {"success": False, "error": f"Employee '{employee_id}' not found"}

    result["_id"] = str(result["_id"])
    result.pop("password_hash", None)
    return {"success": True, "employee": result}


# ── Tool definitions ───────────────────────────────────────────────────────────

GET_ALL_USERS_TOOL = ToolDefinition(
    name="get_all_users",
    description="List all platform users with optional role filter. Admin only.",
    parameters={
        "type": "object",
        "properties": {
            "role_filter": {"type": "string", "description": "Filter by role (admin, manager, candidate, etc.)"},
            "limit": {"type": "integer", "description": "Max users to return", "default": 50},
        },
        "required": [],
    },
    handler=lambda **kw: get_all_users(**kw),
    allowed_roles={"admin"},
    requires_confirmation=False,
    risk_level="low",
)

CREATE_USER_TOOL = ToolDefinition(
    name="create_user",
    description="Create a new user account on the platform. Admin only. Requires confirmation.",
    parameters={
        "type": "object",
        "properties": {
            "email": {"type": "string"},
            "full_name": {"type": "string"},
            "role": {"type": "string", "enum": ["admin", "manager", "candidate", "recruiter", "mentor"]},
            "password": {"type": "string", "description": "Initial password for the account"},
            "department_id": {"type": "string", "description": "Optional department ObjectId"},
            "manager_id": {"type": "string", "description": "Optional manager ObjectId"},
        },
        "required": ["email", "full_name", "role", "password"],
    },
    handler=lambda **kw: create_user(**kw),
    allowed_roles={"admin"},
    requires_confirmation=True,
    risk_level="medium",
)

UPDATE_USER_ROLE_TOOL = ToolDefinition(
    name="update_user_role",
    description="Change a user's role on the platform. Admin only. Requires confirmation.",
    parameters={
        "type": "object",
        "properties": {
            "user_id": {"type": "string", "description": "User ObjectId"},
            "new_role": {"type": "string", "enum": ["admin", "manager", "candidate", "recruiter", "mentor"]},
        },
        "required": ["user_id", "new_role"],
    },
    handler=lambda **kw: update_user_role(**kw),
    allowed_roles={"admin"},
    requires_confirmation=True,
    risk_level="high",
)

ASSIGN_MANAGER_TOOL = ToolDefinition(
    name="assign_manager",
    description="Assign a manager to an employee. Admin only. Requires confirmation.",
    parameters={
        "type": "object",
        "properties": {
            "employee_id": {"type": "string", "description": "Employee ObjectId"},
            "manager_id": {"type": "string", "description": "Manager ObjectId"},
        },
        "required": ["employee_id", "manager_id"],
    },
    handler=lambda **kw: assign_manager(**kw),
    allowed_roles={"admin"},
    requires_confirmation=True,
    risk_level="medium",
)

from fastapi import APIRouter, Depends, HTTPException
from typing import Optional
from datetime import datetime
from bson import ObjectId
from pydantic import BaseModel
from app.routes.auth import require_admin
from app.core.database import get_db
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/departments", tags=["departments"])


class DepartmentCreate(BaseModel):
    name: str
    description: str = ""
    head_manager_id: Optional[str] = None


class DepartmentUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    head_manager_id: Optional[str] = None  # "" = clear the manager; omit = don't change
    is_active: Optional[bool] = None


async def _resolve_manager_name(db, manager_id: Optional[str]) -> Optional[str]:
    if not manager_id:
        return None
    try:
        mgr = await db.users.find_one({"_id": ObjectId(manager_id)}, {"full_name": 1})
        return mgr.get("full_name") if mgr else None
    except Exception:
        return None


@router.get("")
async def list_departments(
    is_active: Optional[bool] = None,
    search: Optional[str] = None,
    _: dict = Depends(require_admin),
):
    """List all departments with member counts and head manager names."""
    db = get_db()
    query: dict = {}
    if is_active is not None:
        query["is_active"] = is_active
    if search:
        query["name"] = {"$regex": search, "$options": "i"}

    departments = await db.departments.find(query).sort("name", 1).to_list(200)
    result = []
    for dept in departments:
        dept_id = str(dept["_id"])
        member_count = await db.users.count_documents({"department_id": dept_id})
        head_manager_name = await _resolve_manager_name(db, dept.get("head_manager_id"))
        result.append({
            "id":                dept_id,
            "name":              dept.get("name", ""),
            "description":       dept.get("description", ""),
            "head_manager_id":   dept.get("head_manager_id"),
            "head_manager_name": head_manager_name,
            "is_active":         dept.get("is_active", True),
            "member_count":      member_count,
            "created_at":        dept["created_at"].isoformat() if isinstance(dept.get("created_at"), datetime) else None,
        })
    return {"departments": result, "total": len(result)}


@router.post("")
async def create_department(
    request: DepartmentCreate,
    current_admin: dict = Depends(require_admin),
):
    """Create a new department and optionally assign a head manager."""
    db = get_db()
    name = request.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Department name is required")

    existing = await db.departments.find_one({"name": {"$regex": f"^{name}$", "$options": "i"}})
    if existing:
        raise HTTPException(status_code=400, detail=f"Department '{name}' already exists")

    # Validate head manager if provided
    head_manager_id = request.head_manager_id or None
    if head_manager_id:
        try:
            mgr = await db.users.find_one({"_id": ObjectId(head_manager_id), "role": "manager"})
        except Exception:
            mgr = None
        if not mgr:
            raise HTTPException(status_code=400, detail="Head manager not found or user is not a manager")

    doc = {
        "name":            name,
        "description":     request.description.strip(),
        "head_manager_id": head_manager_id,
        "is_active":       True,
        "created_by":      str(current_admin["_id"]),
        "created_at":      datetime.utcnow(),
        "updated_at":      datetime.utcnow(),
    }
    result = await db.departments.insert_one(doc)
    dept_id = str(result.inserted_id)

    # Sync: assign manager's department_id to this new department
    if head_manager_id:
        try:
            await db.users.update_one(
                {"_id": ObjectId(head_manager_id)},
                {"$set": {"department_id": dept_id, "updated_at": datetime.utcnow()}},
            )
        except Exception as exc:
            logger.warning("create_department: could not sync manager department_id: %s", exc)

    return {"message": "Department created", "id": dept_id, "name": name}


@router.get("/{dept_id}")
async def get_department(dept_id: str, _: dict = Depends(require_admin)):
    """Get department details with member list."""
    db = get_db()
    try:
        oid = ObjectId(dept_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid department ID")

    dept = await db.departments.find_one({"_id": oid})
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")

    head_manager_name = await _resolve_manager_name(db, dept.get("head_manager_id"))

    members_cursor = db.users.find(
        {"department_id": dept_id},
        {"full_name": 1, "email": 1, "role": 1, "employee_id": 1, "is_active": 1},
    )
    members = []
    async for u in members_cursor:
        members.append({
            "user_id":     str(u["_id"]),
            "full_name":   u.get("full_name", ""),
            "email":       u.get("email", ""),
            "role":        u.get("role", ""),
            "employee_id": u.get("employee_id"),
            "is_active":   u.get("is_active", True),
        })

    return {
        "id":                dept_id,
        "name":              dept.get("name", ""),
        "description":       dept.get("description", ""),
        "head_manager_id":   dept.get("head_manager_id"),
        "head_manager_name": head_manager_name,
        "is_active":         dept.get("is_active", True),
        "member_count":      len(members),
        "members":           members,
        "created_at":        dept["created_at"].isoformat() if isinstance(dept.get("created_at"), datetime) else None,
    }


@router.patch("/{dept_id}")
async def update_department(
    dept_id: str,
    request: DepartmentUpdate,
    _: dict = Depends(require_admin),
):
    """Update department fields. Setting head_manager_id to '' clears the assignment."""
    db = get_db()
    try:
        oid = ObjectId(dept_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid department ID")

    # Fetch current state so we can compare manager changes
    dept = await db.departments.find_one({"_id": oid})
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")

    update_fields: dict = {}

    if request.name is not None:
        name = request.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Department name cannot be empty")
        conflict = await db.departments.find_one(
            {"name": {"$regex": f"^{name}$", "$options": "i"}, "_id": {"$ne": oid}}
        )
        if conflict:
            raise HTTPException(status_code=400, detail=f"Department '{name}' already exists")
        update_fields["name"] = name

    if request.description is not None:
        update_fields["description"] = request.description.strip()

    if request.is_active is not None:
        update_fields["is_active"] = request.is_active

    if request.head_manager_id is not None:
        # "" means clear the manager; non-empty string means assign a new one
        new_mgr_id = request.head_manager_id or None
        old_mgr_id = dept.get("head_manager_id") or None

        if new_mgr_id:
            try:
                mgr = await db.users.find_one({"_id": ObjectId(new_mgr_id), "role": "manager"})
            except Exception:
                mgr = None
            if not mgr:
                raise HTTPException(status_code=400, detail="Head manager not found or user is not a manager")

        update_fields["head_manager_id"] = new_mgr_id

        # Bidirectional sync when the manager actually changed
        if old_mgr_id != new_mgr_id:
            # Remove old manager's department link (only if they were pointing at this dept)
            if old_mgr_id:
                try:
                    await db.users.update_one(
                        {"_id": ObjectId(old_mgr_id), "department_id": dept_id},
                        {"$set": {"department_id": None, "updated_at": datetime.utcnow()}},
                    )
                except Exception as exc:
                    logger.warning("update_department: could not clear old manager dept: %s", exc)

            # Point new manager at this department
            if new_mgr_id:
                try:
                    await db.users.update_one(
                        {"_id": ObjectId(new_mgr_id)},
                        {"$set": {"department_id": dept_id, "updated_at": datetime.utcnow()}},
                    )
                except Exception as exc:
                    logger.warning("update_department: could not set new manager dept: %s", exc)

    if not update_fields:
        raise HTTPException(status_code=400, detail="No fields to update")

    update_fields["updated_at"] = datetime.utcnow()
    await db.departments.update_one({"_id": oid}, {"$set": update_fields})

    return {"message": "Department updated successfully"}


@router.delete("/{dept_id}")
async def delete_department(
    dept_id: str,
    _: dict = Depends(require_admin),
):
    """Delete a department (only if it has no members)."""
    db = get_db()
    try:
        oid = ObjectId(dept_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid department ID")

    member_count = await db.users.count_documents({"department_id": dept_id})
    if member_count > 0:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete department with {member_count} member(s). Reassign members first.",
        )

    result = await db.departments.delete_one({"_id": oid})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Department not found")

    return {"message": "Department deleted successfully"}

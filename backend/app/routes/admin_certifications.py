from fastapi import APIRouter, Depends, HTTPException
from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel
from bson import ObjectId
import logging

from app.routes.auth import require_admin
from app.services.notification_orchestrator import NotificationOrchestrator
from app.core.database import get_db

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/admin-certifications", tags=["admin-certifications"])


class CertificationRequestCreate(BaseModel):
    course_name: str
    platform: str = ""
    description: str = ""
    deadline: Optional[datetime] = None
    target_departments: List[str] = []


@router.post("")
async def create_certification_request(
    body: CertificationRequestCreate,
    current_admin: dict = Depends(require_admin),
):
    if not body.course_name.strip():
        raise HTTPException(status_code=400, detail="Course name is required")

    db = get_db()

    if body.target_departments:
        for dept_id in body.target_departments:
            try:
                dept = await db.departments.find_one({"_id": ObjectId(dept_id)})
            except Exception:
                raise HTTPException(status_code=400, detail=f"Invalid department ID: {dept_id}")
            if not dept:
                raise HTTPException(status_code=400, detail=f"Department not found: {dept_id}")

    doc = {
        "course_name": body.course_name.strip(),
        "platform": body.platform.strip(),
        "description": body.description.strip(),
        "deadline": body.deadline,
        "target_departments": body.target_departments,
        "created_by": str(current_admin["_id"]),
        "created_by_name": current_admin.get("full_name", "Admin"),
        "created_at": datetime.utcnow(),
        "is_active": True,
    }
    result = await db.certification_requests.insert_one(doc)
    request_id = str(result.inserted_id)

    user_filter = {"role": "candidate", "is_active": True}
    if body.target_departments:
        user_filter["department_id"] = {"$in": body.target_departments}

    target_users = await db.users.find(user_filter, {"_id": 1, "full_name": 1}).to_list(1000)

    notified = 0
    for u in target_users:
        sent = await NotificationOrchestrator.send(
            user_id=str(u["_id"]),
            notification_type="certification_requested",
            title=f"New Certification Request: {body.course_name.strip()}",
            message=f"Please submit your {body.platform.strip() or 'course'} certificate for \"{body.course_name.strip()}\"."
                    + (f" Deadline: {body.deadline.strftime('%b %d, %Y')}" if body.deadline else ""),
            category="learning",
            priority="medium",
            dedup_key=f"cert_req:{str(u['_id'])}:{request_id}",
            action_url="/dashboard",
        )
        if sent:
            notified += 1

    await db.audit_logs.insert_one({
        "admin_id": str(current_admin["_id"]),
        "action": "CERT_REQUEST_CREATED",
        "target_type": "CERTIFICATION_REQUEST",
        "target_id": request_id,
        "details": {
            "course_name": body.course_name.strip(),
            "platform": body.platform.strip(),
            "target_departments": body.target_departments,
            "notified_users": notified,
        },
        "timestamp": datetime.utcnow(),
    })

    return {"success": True, "data": {"id": request_id, "notified": notified}}


@router.get("")
async def list_certification_requests(_: dict = Depends(require_admin)):
    db = get_db()
    requests = await db.certification_requests.find({"is_active": True}).sort("created_at", -1).to_list(200)

    dept_ids = set()
    for r in requests:
        dept_ids.update(r.get("target_departments", []))
    dept_map = {}
    if dept_ids:
        valid_ids = []
        for d in dept_ids:
            try:
                valid_ids.append(ObjectId(d))
            except Exception:
                pass
        if valid_ids:
            depts = await db.departments.find({"_id": {"$in": valid_ids}}, {"name": 1}).to_list(100)
            dept_map = {str(d["_id"]): d["name"] for d in depts}

    result = []
    for r in requests:
        rid = str(r["_id"])

        user_filter = {"role": "candidate", "is_active": True}
        td = r.get("target_departments", [])
        if td:
            user_filter["department_id"] = {"$in": td}
        total_users = await db.users.count_documents(user_filter)

        submitted_count = await db.certificates.count_documents({"request_id": rid})

        dept_names = [dept_map.get(d, d) for d in td] if td else ["All Departments"]

        result.append({
            "id": rid,
            "course_name": r.get("course_name", ""),
            "platform": r.get("platform", ""),
            "description": r.get("description", ""),
            "deadline": r["deadline"].isoformat() if isinstance(r.get("deadline"), datetime) else r.get("deadline"),
            "target_departments": td,
            "department_names": dept_names,
            "created_at": r["created_at"].isoformat() if isinstance(r.get("created_at"), datetime) else None,
            "created_by_name": r.get("created_by_name", ""),
            "total_users": total_users,
            "submitted_count": submitted_count,
            "pending_count": max(0, total_users - submitted_count),
        })

    return {"success": True, "data": result}


@router.get("/{request_id}")
async def get_certification_request_directory(request_id: str, _: dict = Depends(require_admin)):
    if not request_id or len(request_id) != 24:
        raise HTTPException(status_code=400, detail="Invalid request ID")
    db = get_db()
    try:
        req = await db.certification_requests.find_one({"_id": ObjectId(request_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid request ID")
    if not req:
        raise HTTPException(status_code=404, detail="Certification request not found")

    td = req.get("target_departments", [])
    user_filter = {"role": "candidate", "is_active": True}
    if td:
        user_filter["department_id"] = {"$in": td}
    target_users = await db.users.find(
        user_filter,
        {"_id": 1, "full_name": 1, "email": 1, "department_id": 1}
    ).to_list(500)

    certs = await db.certificates.find({"request_id": request_id}).to_list(500)
    submission_map = {c["user_id"]: c for c in certs}

    all_dept_ids = set()
    for u in target_users:
        if u.get("department_id"):
            all_dept_ids.add(u["department_id"])
    all_dept_ids.update(td)
    dept_map = {}
    if all_dept_ids:
        valid_ids = []
        for d in all_dept_ids:
            try:
                valid_ids.append(ObjectId(d))
            except Exception:
                pass
        if valid_ids:
            depts = await db.departments.find({"_id": {"$in": valid_ids}}, {"name": 1}).to_list(100)
            dept_map = {str(d["_id"]): d["name"] for d in depts}

    directory = []
    for u in target_users:
        uid = str(u["_id"])
        cert = submission_map.get(uid)
        directory.append({
            "user_id": uid,
            "full_name": u.get("full_name", ""),
            "email": u.get("email", ""),
            "department_id": u.get("department_id"),
            "department_name": dept_map.get(u.get("department_id", ""), "Unassigned"),
            "status": "submitted" if cert else "pending",
            "submitted_at": cert["uploaded_at"].isoformat() if cert and isinstance(cert.get("uploaded_at"), datetime) else None,
            "cert_id": str(cert["_id"]) if cert else None,
            "cert_title": cert.get("title") if cert else None,
            "original_filename": cert.get("original_filename") if cert else None,
        })

    dept_names = [dept_map.get(d, d) for d in td] if td else ["All Departments"]

    return {
        "success": True,
        "data": {
            "id": str(req["_id"]),
            "course_name": req.get("course_name", ""),
            "platform": req.get("platform", ""),
            "description": req.get("description", ""),
            "deadline": req["deadline"].isoformat() if isinstance(req.get("deadline"), datetime) else req.get("deadline"),
            "target_departments": td,
            "department_names": dept_names,
            "created_at": req["created_at"].isoformat() if isinstance(req.get("created_at"), datetime) else None,
            "created_by_name": req.get("created_by_name", ""),
            "is_active": req.get("is_active", True),
            "directory": directory,
            "total_users": len(target_users),
            "submitted_count": len(submission_map),
            "pending_count": len(target_users) - len(submission_map),
        }
    }


@router.delete("/{request_id}")
async def delete_certification_request(request_id: str, current_admin: dict = Depends(require_admin)):
    if not request_id or len(request_id) != 24:
        raise HTTPException(status_code=400, detail="Invalid request ID")
    db = get_db()
    try:
        result = await db.certification_requests.update_one(
            {"_id": ObjectId(request_id)},
            {"$set": {"is_active": False}}
        )
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid request ID")
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Certification request not found")

    await db.audit_logs.insert_one({
        "admin_id": str(current_admin["_id"]),
        "action": "CERT_REQUEST_DELETED",
        "target_type": "CERTIFICATION_REQUEST",
        "target_id": request_id,
        "details": {},
        "timestamp": datetime.utcnow(),
    })

    return {"success": True}

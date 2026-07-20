"""
Academy Session & Attendance Management

Endpoints:
  POST   /api/academy/sessions                         — Create a session (admin)
  GET    /api/academy/sessions                         — List sessions (admin)
  GET    /api/academy/sessions/{id}                    — Session detail (admin)
  DELETE /api/academy/sessions/{id}                    — Delete session (admin)
  POST   /api/academy/sessions/{id}/start-attendance   — Start code-based attendance (admin)
  GET    /api/academy/sessions/{id}/active-code         — Get current live code (admin)
  POST   /api/academy/sessions/{id}/end-attendance     — Stop code rotation (admin)
  POST   /api/academy/sessions/{id}/upload-teams       — Upload Teams Excel (admin)
  GET    /api/academy/sessions/{id}/attendance          — Attendance list for a session (admin)
  GET    /api/academy/attendance                        — All attendance records (admin)
  GET    /api/academy/employee/sessions                 — Sessions visible to current employee
  POST   /api/academy/employee/mark-attendance          — Employee submits code
  GET    /api/academy/employee/my-attendance             — Employee's own history
  GET    /api/academy/venue-locations                    — List saved venue GPS locations (admin)
  POST   /api/academy/venue-locations                    — Save/update a venue's GPS location + radius (admin)
"""

import os
import re
import math
import random
import string
import asyncio
import logging
from datetime import datetime, timedelta
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query
from pydantic import BaseModel
from bson import ObjectId
from pymongo.errors import DuplicateKeyError, BulkWriteError

from app.core.database import get_db
from app.routes.auth import require_admin, get_current_user, RoleChecker

require_session_host = RoleChecker(["admin", "employee", "manager"])

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/academy", tags=["Academy"])


# ── Pydantic Models ──────────────────────────────────────────────

class SessionCreate(BaseModel):
    title: str
    description: str = ""
    purpose: str = ""                     # reason for the session
    session_type: str = "physical"        # physical | online
    session_category: str = "training"    # training | quick_connect
    department: str = "all"               # department name or "all"
    duration_minutes: int = 60
    scheduled_date: Optional[str] = None  # ISO date string e.g. "2026-06-20"
    scheduled_time: Optional[str] = None  # HH:MM 24h e.g. "10:00"
    batch_count: int = 0                  # 0 = no batches, 2 = split into 2, etc.
    batch_names: Optional[List[str]] = [] # optional custom batch labels
    venue: Optional[str] = None           # physical session venue
    geofence_enabled: bool = False        # require employees to be near the venue to mark attendance


class AttendanceCodeSubmit(BaseModel):
    session_id: str
    code: str
    lat: Optional[float] = None
    lng: Optional[float] = None
    accuracy: Optional[float] = None


class VenueLocationSet(BaseModel):
    venue: str
    lat: float
    lng: float
    radius_m: int = 175


# ── Helpers ──────────────────────────────────────────────────────

def _generate_code(length: int = 6) -> str:
    chars = string.ascii_uppercase + string.digits
    # avoid confusing chars
    chars = chars.replace("O", "").replace("0", "").replace("I", "").replace("1", "").replace("L", "")
    return "".join(random.choices(chars, k=length))


def _serialize(doc: dict) -> dict:
    if not doc:
        return doc
    out = {}
    for k, v in doc.items():
        if k == "_id":
            out["id"] = str(v)
        elif isinstance(v, ObjectId):
            out[k] = str(v)
        elif isinstance(v, datetime):
            out[k] = v.isoformat()
        else:
            out[k] = v
    return out


def _haversine_distance_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance between two lat/lng points, in meters."""
    r = 6371000  # Earth radius, meters
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _evaluate_geofence(
    radius_m: float,
    lat: Optional[float],
    lng: Optional[float],
    accuracy: Optional[float],
    venue_lat: float,
    venue_lng: float,
) -> dict:
    """Decide whether a submitted GPS reading is within the venue's geofence.

    Returns {"distance_m", "location_unverified", "within_radius"}. A reading
    with no coordinates, or with accuracy worse than the radius (too imprecise
    to trust either way), is marked unverified and passed through rather than
    rejected — the host can review it manually instead of blocking attendance
    on a bad GPS fix.
    """
    if lat is None or lng is None:
        return {"distance_m": None, "location_unverified": True, "within_radius": True}
    if accuracy is not None and accuracy > radius_m:
        return {"distance_m": None, "location_unverified": True, "within_radius": True}
    distance_m = _haversine_distance_m(lat, lng, venue_lat, venue_lng)
    return {"distance_m": distance_m, "location_unverified": False, "within_radius": distance_m <= radius_m}


def _is_session_expired(session: dict) -> bool:
    """Check if a session has passed its scheduled end time."""
    sched = session.get("scheduled_date")
    if not sched:
        return False
    dur = session.get("duration_minutes", 60)
    session_end = sched + timedelta(minutes=dur)
    return datetime.utcnow() > session_end


async def _create_absent_records(db, session: dict, session_id_str: str):
    """Create is_present=False records for roster members who have no attendance record."""
    dept = session.get("department", "all")
    user_filter = {"role": {"$in": ["candidate", "employee"]}, "is_active": True}
    if dept and dept != "all":
        dept_doc = await db.departments.find_one(
            {"name": {"$regex": f"^{re.escape(dept)}$", "$options": "i"}}, {"_id": 1}
        )
        if dept_doc:
            user_filter["department_id"] = str(dept_doc["_id"])

    all_employees = await db.users.find(
        user_filter, {"_id": 1, "full_name": 1, "email": 1}
    ).to_list(500)

    existing_cursor = db.academy_attendance.find({"session_id": session_id_str}, {"user_id": 1})
    existing_ids = {doc["user_id"] async for doc in existing_cursor}

    now = datetime.utcnow()
    absent_docs = []
    for emp in all_employees:
        uid = str(emp["_id"])
        if uid not in existing_ids:
            absent_docs.append({
                "session_id": session_id_str,
                "session_title": session.get("title"),
                "user_id": uid,
                "user_name": emp.get("full_name"),
                "user_email": emp.get("email"),
                "is_present": False,
                "source": "auto_absent",
                "marked_at": now,
            })

    if absent_docs:
        try:
            await db.academy_attendance.insert_many(absent_docs, ordered=False)
        except BulkWriteError as e:
            # A concurrent insert (e.g. the employee marking present at the same
            # moment this runs) can race the existing_ids check above and trip
            # the unique (session_id, user_id) index — that record is fine as-is.
            non_dup = [err for err in e.details.get("writeErrors", []) if err.get("code") != 11000]
            if non_dup:
                raise

    present_count = len(existing_ids)
    total_count = len(all_employees)
    return present_count, total_count


async def _auto_expire_session(db, session: dict) -> dict:
    """If session time has elapsed and it's still active/scheduled, mark it completed."""
    if session.get("status") not in ("active", "scheduled"):
        return session
    if not _is_session_expired(session):
        return session

    was_active = session.get("status") == "active"
    oid = session["_id"]
    sid = str(oid)
    now = datetime.utcnow()

    present_count = 0
    total_count = 0
    if was_active:
        present_count, total_count = await _create_absent_records(db, session, sid)
    else:
        present_count = await db.academy_attendance.count_documents({"session_id": sid, "is_present": True})

    update = {
        "status": "completed",
        "attendance_active": False,
        "current_code": None,
        "attendance_count": present_count,
        "completed_at": now,
        "auto_expired": True,
    }
    if total_count:
        update["total_attendees"] = total_count

    await db.academy_sessions.update_one({"_id": oid}, {"$set": update})
    for k, v in update.items():
        session[k] = v
    return session


# ══════════════════════════════════════════════════════════════════
# ADMIN ENDPOINTS
# ══════════════════════════════════════════════════════════════════

@router.post("/sessions")
async def create_session(
    body: SessionCreate,
    admin: dict = Depends(require_session_host),
):
    """Create a new academy session."""
    title = body.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Session title is required")

    db = get_db()
    now = datetime.utcnow()

    if body.duration_minutes < 15 or body.duration_minutes > 480:
        raise HTTPException(status_code=400, detail="Duration must be between 15 and 480 minutes")

    # A missing/unparseable date must never silently fall back to "now" — that
    # would make a session created "for 10PM" immediately live at creation time,
    # regardless of the time the host actually picked.
    if not body.scheduled_date:
        raise HTTPException(status_code=400, detail="Scheduled date is required")
    try:
        date_str = body.scheduled_date.split("T")[0]
        time_str = body.scheduled_time or "09:00"
        scheduled = datetime.fromisoformat(f"{date_str}T{time_str}:00")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid scheduled date or time")
    creator_role_check = admin.get("role", "admin")
    if scheduled and scheduled < now and creator_role_check != "admin":
        raise HTTPException(status_code=400, detail="Cannot schedule a session in the past")

    # Minimum lead time: training = 1 hour, quick connect = 10 minutes
    creator_role = admin.get("role", "admin")
    category = body.session_category if body.session_category in ("training", "quick_connect") else "training"
    if scheduled and creator_role != "admin":
        min_lead = timedelta(hours=1) if category == "training" else timedelta(minutes=10)
        if scheduled - now < min_lead:
            label = "1 hour" if category == "training" else "10 minutes"
            raise HTTPException(status_code=400, detail=f"Sessions must be requested at least {label} before start time")

    # Check venue + time conflict
    venue_val = body.venue.strip() if body.venue else None

    geofence_enabled = bool(body.geofence_enabled and venue_val and body.session_type == "physical")
    dept_val = body.department
    dept_lookup_needed = bool(dept_val and dept_val != "all")

    # These three lookups are independent of each other — run them concurrently
    # instead of paying for three sequential round-trips.
    async def _lookup_venue_loc():
        if not geofence_enabled:
            return None
        return await db.academy_venue_locations.find_one(
            {"venue": {"$regex": f"^{re.escape(venue_val)}$", "$options": "i"}}
        )

    async def _lookup_conflict():
        if not (scheduled and venue_val):
            return None
        session_end = scheduled + timedelta(minutes=body.duration_minutes)
        return await db.academy_sessions.find_one({
            "venue": {"$regex": f"^{re.escape(venue_val)}$", "$options": "i"},
            "status": {"$nin": ["cancelled", "rejected"]},
            "scheduled_date": {"$lt": session_end, "$gte": scheduled - timedelta(minutes=body.duration_minutes)},
        })

    async def _lookup_dept():
        if not dept_lookup_needed:
            return None
        return await db.departments.find_one(
            {"name": {"$regex": f"^{re.escape(dept_val)}$", "$options": "i"}}, {"name": 1}
        )

    venue_loc, conflict, dept_match = await asyncio.gather(
        _lookup_venue_loc(), _lookup_conflict(), _lookup_dept()
    )

    if geofence_enabled and not venue_loc:
        raise HTTPException(
            status_code=400,
            detail=f"Location verification requires venue '{venue_val}' to have a saved location. Set it up first under Venue Locations.",
        )

    if scheduled and venue_val and conflict:
        raise HTTPException(
            status_code=400,
            detail=f"Venue '{venue_val}' is already booked for '{conflict.get('title')}' at that time. Choose a different venue or time."
        )

    # Build batch info
    batches = []
    if body.batch_count >= 2:
        for i in range(body.batch_count):
            label = body.batch_names[i] if body.batch_names and i < len(body.batch_names) else f"Batch {i + 1}"
            batches.append({"index": i, "label": label, "employee_ids": []})

    is_admin_created = creator_role == "admin"

    # Resolve department to canonical DB name
    if dept_lookup_needed and dept_match:
        dept_val = dept_match["name"]

    doc = {
        "title": title,
        "description": body.description.strip(),
        "purpose": body.purpose.strip() if body.purpose else "",
        "session_type": body.session_type if category == "training" else "physical",
        "session_category": category,
        "department": dept_val,
        "duration_minutes": body.duration_minutes,
        "venue": body.venue.strip() if body.venue else None,
        "geofence_enabled": geofence_enabled,
        "scheduled_date": scheduled,
        "scheduled_time": body.scheduled_time or "09:00",
        "created_by": str(admin["_id"]),
        "created_by_name": admin.get("full_name", "Admin"),
        "created_by_role": creator_role,
        "created_at": now,
        "approval_status": "approved" if is_admin_created else "pending",
        "status": "scheduled" if is_admin_created else "pending_approval",
        "batches": batches,
        "attendance_active": False,
        "current_code": None,
        "code_generated_at": None,
        "attendance_count": 0,
    }
    result = await db.academy_sessions.insert_one(doc)

    if not is_admin_created:
        admins = await db.users.find({"role": "admin", "is_active": True}, {"_id": 1}).to_list(20)
        notifs = [{
            "user_id": str(a["_id"]),
            "type": "session_approval_request",
            "category": "general",
            "priority": "high",
            "title": "Session Approval Required",
            "message": f'{admin.get("full_name", "An employee")} requested a {category.replace("_", " ")} session: "{title}"',
            "read": False,
            "created_at": now,
            "action_url": "/admin/academy",
            "dedup_key": f"session_approval:{result.inserted_id}",
            "metadata": {"session_id": str(result.inserted_id)},
        } for a in admins]
        if notifs:
            await db.notifications.insert_many(notifs)
    doc["_id"] = result.inserted_id
    return {"status": "success", "session": _serialize(doc)}


@router.get("/sessions")
async def list_sessions(
    status: Optional[str] = None,
    department: Optional[str] = None,
    _: dict = Depends(require_admin),
):
    """List all sessions with optional filters."""
    db = get_db()
    query = {}
    if status:
        query["status"] = status
    if department and department != "all":
        query["department"] = {"$in": [department, "all"]}

    cursor = db.academy_sessions.find(query).sort("scheduled_date", -1)
    docs = await cursor.to_list(200)
    for doc in docs:
        await _auto_expire_session(db, doc)
        if doc.get("status") in ("active", "completed"):
            present = await db.academy_attendance.count_documents({"session_id": str(doc["_id"]), "is_present": True})
            if present != doc.get("attendance_count", 0):
                await db.academy_sessions.update_one({"_id": doc["_id"]}, {"$set": {"attendance_count": present}})
                doc["attendance_count"] = present
    return [_serialize(d) for d in docs]


@router.get("/sessions/{session_id}")
async def get_session(session_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    try:
        doc = await db.academy_sessions.find_one({"_id": ObjectId(session_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    if not doc:
        raise HTTPException(status_code=404, detail="Session not found")
    doc = await _auto_expire_session(db, doc)
    result = _serialize(doc)
    # Non-admin users can't see the live code (they must enter it themselves)
    if user.get("role") not in ("admin", "employee", "manager") or str(user["_id"]) != doc.get("created_by"):
        result.pop("current_code", None)
        result.pop("code_generated_at", None)
    return result


@router.delete("/sessions/{session_id}")
async def delete_session(session_id: str, _: dict = Depends(require_admin)):
    db = get_db()
    try:
        result = await db.academy_sessions.delete_one({"_id": ObjectId(session_id)})
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Session not found")
    await db.academy_attendance.delete_many({"session_id": session_id})
    return {"status": "deleted"}


@router.patch("/sessions/{session_id}/approve")
async def approve_session(session_id: str, _: dict = Depends(require_admin)):
    """Admin approves a pending session request."""
    db = get_db()
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    session = await db.academy_sessions.find_one({"_id": oid})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.get("approval_status") != "pending":
        raise HTTPException(status_code=400, detail="Session is not pending approval")

    # Check venue conflict before approving
    venue = session.get("venue")
    sched = session.get("scheduled_date")
    dur = session.get("duration_minutes", 60)
    if venue and sched:
        session_end = sched + timedelta(minutes=dur)
        conflict = await db.academy_sessions.find_one({
            "_id": {"$ne": oid},
            "venue": {"$regex": f"^{re.escape(venue)}$", "$options": "i"},
            "approval_status": "approved",
            "status": {"$nin": ["cancelled", "rejected", "completed"]},
            "scheduled_date": {"$lt": session_end, "$gte": sched - timedelta(minutes=dur)},
        })
        if conflict:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot approve — venue '{venue}' is already booked for '{conflict.get('title')}' at that time. Ask {session.get('created_by_name')} to reschedule or change venue."
            )

    now = datetime.utcnow()
    await db.academy_sessions.update_one(
        {"_id": oid},
        {"$set": {"approval_status": "approved", "status": "scheduled", "approved_at": now}}
    )
    creator_id = session.get("created_by")
    if creator_id:
        await db.notifications.insert_one({
            "user_id": creator_id,
            "type": "session_approved",
            "category": "general",
            "priority": "medium",
            "title": "Session Approved",
            "message": f'Your session "{session.get("title")}" has been approved and is now scheduled.',
            "read": False,
            "created_at": now,
            "action_url": "/sessions",
            "dedup_key": f"session_approved:{session_id}",
        })

    # Notify target interns
    dept = session.get("department", "all")
    intern_filter = {"role": {"$in": ["candidate", "employee"]}, "is_active": True}
    if dept and dept != "all":
        dept_doc = await db.departments.find_one({"name": {"$regex": f"^{re.escape(dept)}$", "$options": "i"}}, {"_id": 1})
        if dept_doc:
            intern_filter["department_id"] = str(dept_doc["_id"])
    interns = await db.users.find(intern_filter, {"_id": 1}).to_list(300)

    sched = session.get("scheduled_date")
    time_str = session.get("scheduled_time", "")
    date_display = sched.strftime("%d %b %Y") if sched else "TBD"
    time_display = f" at {time_str}" if time_str else ""

    intern_notifs = [{
        "user_id": str(u["_id"]),
        "type": "session_scheduled",
        "category": "general",
        "priority": "medium",
        "title": "New Session Scheduled",
        "message": f'"{session.get("title")}" on {date_display}{time_display}. Open Sessions to join.',
        "read": False,
        "created_at": now,
        "action_url": "/sessions",
        "dedup_key": f"session_notify:{session_id}:{u['_id']}",
    } for u in interns if str(u["_id"]) != creator_id]
    if intern_notifs:
        await db.notifications.insert_many(intern_notifs)

    return {"status": "approved"}


@router.patch("/sessions/{session_id}/reject")
async def reject_session(session_id: str, _: dict = Depends(require_admin)):
    """Admin rejects a pending session request."""
    db = get_db()
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    session = await db.academy_sessions.find_one({"_id": oid})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.get("approval_status") != "pending":
        raise HTTPException(status_code=400, detail="Session is not pending approval")

    now = datetime.utcnow()
    await db.academy_sessions.update_one(
        {"_id": oid},
        {"$set": {"approval_status": "rejected", "status": "rejected", "rejected_at": now}}
    )
    creator_id = session.get("created_by")
    if creator_id:
        await db.notifications.insert_one({
            "user_id": creator_id,
            "type": "session_rejected",
            "category": "general",
            "priority": "medium",
            "title": "Session Not Approved",
            "message": f'Your session request "{session.get("title")}" was not approved. Contact your admin for details.',
            "read": False,
            "created_at": now,
            "action_url": "/sessions",
            "dedup_key": f"session_rejected:{session_id}",
        })
    return {"status": "rejected"}


@router.patch("/sessions/{session_id}/cancel")
async def cancel_session(session_id: str, _: dict = Depends(require_admin)):
    """Cancel a scheduled session."""
    db = get_db()
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    session = await db.academy_sessions.find_one({"_id": oid})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.get("status") == "completed":
        raise HTTPException(status_code=400, detail="Cannot cancel a completed session")
    await db.academy_sessions.update_one(
        {"_id": oid},
        {"$set": {"status": "cancelled", "attendance_active": False, "current_code": None, "cancelled_at": datetime.utcnow()}}
    )
    return {"status": "cancelled"}


@router.get("/sessions/{session_id}/live-roster")
async def get_live_roster(session_id: str, _: dict = Depends(require_session_host)):
    """Get all target employees for a session with their attendance status (for live display)."""
    db = get_db()
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    session = await db.academy_sessions.find_one({"_id": oid})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    if not _is_session_owner(session, _):
        raise HTTPException(status_code=403, detail="Only the session host can view the roster")

    # Get target employees based on department
    dept = session.get("department", "all")
    user_filter = {"role": {"$in": ["candidate", "employee"]}, "is_active": True}
    if dept and dept != "all":
        dept_doc = await db.departments.find_one({"name": {"$regex": f"^{re.escape(dept)}$", "$options": "i"}}, {"_id": 1})
        if dept_doc:
            user_filter["department_id"] = str(dept_doc["_id"])

    employees = await db.users.find(user_filter, {"full_name": 1, "email": 1, "employee_id": 1}).to_list(300)

    # Get who already marked attendance
    marked_cursor = db.academy_attendance.find({"session_id": session_id}, {"user_id": 1})
    marked_ids = {doc["user_id"] async for doc in marked_cursor}

    roster = []
    for emp in employees:
        uid = str(emp["_id"])
        roster.append({
            "user_id": uid,
            "full_name": emp.get("full_name", "—"),
            "email": emp.get("email"),
            "employee_id": emp.get("employee_id"),
            "marked": uid in marked_ids,
        })

    roster.sort(key=lambda r: (not r["marked"], r["full_name"].lower()))
    return {"total": len(roster), "marked": len(marked_ids), "roster": roster}


@router.post("/sessions/{session_id}/manual-mark/{user_id}")
async def manual_mark_attendance(session_id: str, user_id: str, admin: dict = Depends(require_session_host)):
    """Host manually marks attendance for an employee (for those with connectivity issues)."""
    db = get_db()
    try:
        s_oid = ObjectId(session_id)
        u_oid = ObjectId(user_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid ID")

    session = await db.academy_sessions.find_one({"_id": s_oid})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    if not _is_session_owner(session, admin):
        raise HTTPException(status_code=403, detail="Only the session host can mark attendance")

    user = await db.users.find_one({"_id": u_oid}, {"full_name": 1, "email": 1})
    if not user:
        raise HTTPException(status_code=404, detail="Employee not found")

    existing = await db.academy_attendance.find_one({"session_id": session_id, "user_id": user_id})
    if existing:
        return {"status": "already_marked"}

    try:
        await db.academy_attendance.insert_one({
            "session_id": session_id,
            "session_title": session.get("title"),
            "user_id": user_id,
            "user_name": user.get("full_name"),
            "user_email": user.get("email"),
            "is_present": True,
            "source": "manual",
            "marked_by": str(admin["_id"]),
            "marked_at": datetime.utcnow(),
        })
    except DuplicateKeyError:
        return {"status": "already_marked"}
    return {"status": "marked", "user_name": user.get("full_name")}


def _is_session_owner(session: dict, user: dict) -> bool:
    """Check if user is the session creator or an admin."""
    if user.get("role") == "admin":
        return True
    return session.get("created_by") == str(user["_id"])


# ── Venue Locations (for geofenced attendance) ───────────────────

@router.get("/venue-locations")
async def list_venue_locations(_: dict = Depends(require_admin)):
    """List all venues that have a saved GPS location for geofencing."""
    db = get_db()
    docs = await db.academy_venue_locations.find().to_list(200)
    return [_serialize(d) for d in docs]


@router.post("/venue-locations")
async def set_venue_location(body: VenueLocationSet, admin: dict = Depends(require_admin)):
    """Save (or update) the GPS location + geofence radius for a named venue."""
    venue = body.venue.strip()
    if not venue:
        raise HTTPException(status_code=400, detail="Venue name is required")
    if body.radius_m < 20 or body.radius_m > 1000:
        raise HTTPException(status_code=400, detail="Radius must be between 20 and 1000 meters")

    db = get_db()
    now = datetime.utcnow()
    await db.academy_venue_locations.update_one(
        {"venue": {"$regex": f"^{re.escape(venue)}$", "$options": "i"}},
        {"$set": {
            "venue": venue,
            "lat": body.lat,
            "lng": body.lng,
            "radius_m": body.radius_m,
            "updated_at": now,
            "updated_by": admin.get("full_name", "Admin"),
        }},
        upsert=True,
    )
    return {"status": "success"}


# ── Physical Attendance: Code Generation ─────────────────────────

@router.post("/sessions/{session_id}/start-attendance")
async def start_attendance(session_id: str, admin: dict = Depends(require_session_host)):
    """Start live code-based attendance for a physical session."""
    db = get_db()
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    session = await db.academy_sessions.find_one({"_id": oid})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    if not _is_session_owner(session, admin):
        raise HTTPException(status_code=403, detail="Only the session host can manage attendance")

    if _is_session_expired(session):
        await _auto_expire_session(db, session)
        raise HTTPException(status_code=400, detail="Cannot start attendance — session time has already elapsed")

    code = _generate_code(7)
    now = datetime.utcnow()

    await db.academy_sessions.update_one(
        {"_id": oid},
        {"$set": {
            "attendance_active": True,
            "current_code": code,
            "code_generated_at": now,
            "status": "active",
        }}
    )
    return {"status": "active", "code": code, "generated_at": now.isoformat(), "expires_in_seconds": 20}


@router.get("/sessions/{session_id}/active-code")
async def get_active_code(session_id: str, _: dict = Depends(require_session_host)):
    """Get or refresh the current attendance code. Auto-regenerates if expired (>20s)."""
    db = get_db()
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    session = await db.academy_sessions.find_one({"_id": oid})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    if not _is_session_owner(session, _):
        raise HTTPException(status_code=403, detail="Only the session host can view the code")

    if _is_session_expired(session):
        await _auto_expire_session(db, session)
        return {"status": "expired", "code": None}

    if not session.get("attendance_active"):
        return {"status": "inactive", "code": None}

    now = datetime.utcnow()
    generated_at = session.get("code_generated_at") or now
    elapsed = (now - generated_at).total_seconds()

    if elapsed >= 20:
        code = _generate_code(7)
        await db.academy_sessions.update_one(
            {"_id": oid},
            {"$set": {"current_code": code, "code_generated_at": now}}
        )
        return {"status": "active", "code": code, "generated_at": now.isoformat(), "expires_in_seconds": 20}

    return {
        "status": "active",
        "code": session["current_code"],
        "generated_at": generated_at.isoformat(),
        "expires_in_seconds": max(1, int(20 - elapsed)),
    }


@router.post("/sessions/{session_id}/end-attendance")
async def end_attendance(session_id: str, _: dict = Depends(require_session_host)):
    """Stop code rotation, create absent records, and mark session completed."""
    db = get_db()
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    session = await db.academy_sessions.find_one({"_id": oid})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if not _is_session_owner(session, _):
        raise HTTPException(status_code=403, detail="Only the session host can end attendance")

    if session.get("status") == "completed":
        return {
            "status": "already_completed",
            "attendance_count": session.get("attendance_count", 0),
            "total_attendees": session.get("total_attendees", 0),
        }

    present_count, total_count = await _create_absent_records(db, session, session_id)

    await db.academy_sessions.update_one(
        {"_id": oid},
        {"$set": {
            "attendance_active": False,
            "current_code": None,
            "status": "completed",
            "attendance_count": present_count,
            "total_attendees": total_count,
            "completed_at": datetime.utcnow(),
        }}
    )
    return {"status": "completed", "attendance_count": present_count, "total_attendees": total_count}


# ── Online Attendance: Teams Excel Upload ────────────────────────

@router.post("/sessions/{session_id}/upload-teams")
async def upload_teams_attendance(
    session_id: str,
    file: UploadFile = File(...),
    min_presence_minutes: int = Form(0),
    min_presence_pct: int = Form(75),
    department: str = Form(""),
    admin: dict = Depends(require_admin),
):
    """Upload Teams/online meeting attendance CSV/Excel. Matches by email first, then name."""
    db = get_db()
    try:
        oid = ObjectId(session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    session = await db.academy_sessions.find_one({"_id": oid})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    import tempfile
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in (".xlsx", ".xls", ".csv"):
        raise HTTPException(status_code=400, detail="Please upload a CSV or Excel file")

    content = await file.read()
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=ext)
    tmp.write(content)
    tmp.close()

    try:
        import pandas as pd
        import io as _io

        if ext == ".csv":
            # Decode with encoding fallback
            raw_text = None
            for enc in ("utf-16", "utf-8-sig", "utf-8", "latin-1"):
                try:
                    raw_text = content.decode(enc)
                    break
                except (UnicodeDecodeError, UnicodeError):
                    continue
            if raw_text is None:
                raise HTTPException(status_code=400, detail="Could not decode CSV — please re-save as UTF-8")

            # Teams CSVs have multiple sections (Summary, Participants, Activities, Engagement).
            # Extract only the "Participants" section which has the attendance data.
            lines = raw_text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
            participant_lines = []
            in_section = False
            for line in lines:
                stripped = line.strip()
                if re.match(r"^2\.\s*Participants", stripped, re.IGNORECASE):
                    in_section = True
                    continue
                if in_section and re.match(r"^[3-9]\.\s", stripped):
                    break
                if in_section and stripped:
                    participant_lines.append(line)

            if participant_lines:
                csv_text = "\n".join(participant_lines)
            else:
                csv_text = raw_text

            df = pd.read_csv(_io.StringIO(csv_text), sep=None, engine="python")
        else:
            df = pd.read_excel(tmp.name, engine="openpyxl" if ext == ".xlsx" else None)

        df.columns = [c.strip().lower().replace(" ", "_") for c in df.columns]

        name_col = email_col = duration_col = None
        for c in df.columns:
            cl = c.lower() if isinstance(c, str) else str(c).lower()
            # Name column: prefer "full_name" > "participant" > any "name"
            if "full" in cl and "name" in cl:
                name_col = c
            elif ("participant" in cl or "attendee" in cl) and "name" not in cl and not name_col:
                name_col = c
            elif "name" in cl and not name_col:
                name_col = c
            # Email column
            if ("email" in cl or "mail" in cl or "upn" in cl) and not email_col:
                email_col = c
            # Duration column: prefer "in-meeting" / "in_meeting" > "attendance" > any "duration" > "time"
            if "duration" in cl and ("meeting" in cl or "in-meeting" in cl or "in_meeting" in cl):
                duration_col = c
            elif "duration" in cl and "attendance" in cl and not duration_col:
                duration_col = c
            elif "duration" in cl and not duration_col:
                duration_col = c
            elif "total_time" in cl and not duration_col:
                duration_col = c

        if not name_col:
            # Fallback: use the first column if it looks like names
            first_col = df.columns[0] if len(df.columns) > 0 else None
            if first_col and df[first_col].dtype == object:
                name_col = first_col
            else:
                raise HTTPException(status_code=400, detail="Could not find a 'Name' column. Expected columns like: Name, Full Name, Participant, Attendee")

        session_duration = session.get("duration_minutes", 60)
        min_minutes = min_presence_minutes if min_presence_minutes > 0 else session_duration * (min_presence_pct / 100)
        now = datetime.utcnow()

        records = []
        for _, row in df.iterrows():
            full_name = str(row.get(name_col, "")).strip()
            if not full_name or full_name.lower() in ("nan", ""):
                continue

            email = str(row.get(email_col, "")).strip().lower() if email_col else ""
            if email == "nan":
                email = ""

            raw_dur = str(row.get(duration_col, "0")) if duration_col else "0"
            minutes = _parse_duration_to_minutes(raw_dur)

            records.append({
                "name_from_csv": full_name,
                "email_from_csv": email,
                "duration_minutes": round(minutes, 1),
                "is_present": minutes >= min_minutes,
            })

        # Build user lookup — only interns (candidates), scoped to department
        dept_name = department.strip() if department else (session.get("department") or "all")
        user_filter = {"role": "candidate", "is_active": True}
        if dept_name and dept_name != "all":
            dept_doc = await db.departments.find_one(
                {"name": {"$regex": f"^{re.escape(dept_name)}$", "$options": "i"}}, {"_id": 1}
            )
            if dept_doc:
                user_filter["department_id"] = str(dept_doc["_id"])

        all_users = await db.users.find(user_filter, {"full_name": 1, "email": 1}).to_list(500)
        email_map = {u["email"].lower(): u for u in all_users if u.get("email")}
        name_map = {u["full_name"].lower(): u for u in all_users if u.get("full_name")}

        marked = 0
        matched_user_ids = set()
        attendance_docs = []
        for rec in records:
            matched_user = None
            if rec["email_from_csv"]:
                matched_user = email_map.get(rec["email_from_csv"])
            if not matched_user:
                matched_user = name_map.get(rec["name_from_csv"].lower())
            if not matched_user:
                for uname, u in name_map.items():
                    if rec["name_from_csv"].lower() in uname or uname in rec["name_from_csv"].lower():
                        matched_user = u
                        break

            if not matched_user:
                continue

            uid = str(matched_user["_id"])
            matched_user_ids.add(uid)

            attendance_docs.append({
                "session_id": session_id,
                "session_title": session.get("title"),
                "user_id": uid,
                "user_name": matched_user.get("full_name"),
                "user_email": matched_user.get("email"),
                "name_from_excel": rec["name_from_csv"],
                "duration_minutes": rec["duration_minutes"],
                "is_present": rec["is_present"],
                "source": "teams_excel",
                "marked_at": now,
            })
            if rec["is_present"]:
                marked += 1

        # Create absent records for department interns not in CSV
        absent_docs = []
        for u in all_users:
            uid = str(u["_id"])
            if uid not in matched_user_ids:
                absent_docs.append({
                    "session_id": session_id,
                    "session_title": session.get("title"),
                    "user_id": uid,
                    "user_name": u.get("full_name"),
                    "user_email": u.get("email"),
                    "is_present": False,
                    "source": "auto_absent",
                    "marked_at": now,
                })

        if attendance_docs or absent_docs:
            await db.academy_attendance.delete_many({"session_id": session_id, "source": {"$in": ["teams_excel", "auto_absent"]}})
            # A record from another source (e.g. manual/code) may already exist for a
            # matched user — ordered=False lets the rest of the batch insert past that
            # single duplicate-key conflict instead of aborting.
            if attendance_docs:
                try:
                    await db.academy_attendance.insert_many(attendance_docs, ordered=False)
                except BulkWriteError as e:
                    if any(err.get("code") != 11000 for err in e.details.get("writeErrors", [])):
                        raise
            if absent_docs:
                try:
                    await db.academy_attendance.insert_many(absent_docs, ordered=False)
                except BulkWriteError as e:
                    if any(err.get("code") != 11000 for err in e.details.get("writeErrors", [])):
                        raise

        total_roster = len(all_users)
        await db.academy_sessions.update_one(
            {"_id": oid},
            {"$set": {
                "status": "completed",
                "attendance_count": marked,
                "total_attendees": total_roster,
                "completed_at": now,
            }}
        )

        return {
            "status": "success",
            "total_rows": len(records),
            "matched_interns": len(matched_user_ids),
            "skipped": len(records) - len(matched_user_ids),
            "present": marked,
            "absent": len(records) - marked + len(absent_docs),
            "total_roster": total_roster,
            "threshold_minutes": round(min_minutes),
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Teams Excel parse error: %s", e)
        raise HTTPException(status_code=400, detail=f"Failed to parse Excel file: {str(e)}")
    finally:
        try:
            os.unlink(tmp.name)
        except Exception:
            pass


def _parse_duration_to_minutes(raw: str) -> float:
    """Parse various duration formats to minutes."""
    raw = raw.strip()
    if not raw or raw.lower() == "nan":
        return 0.0

    # "1h 23m 45s" format
    h = m = s = 0
    h_match = re.search(r"(\d+)\s*h", raw, re.IGNORECASE)
    m_match = re.search(r"(\d+)\s*m", raw, re.IGNORECASE)
    s_match = re.search(r"(\d+)\s*s", raw, re.IGNORECASE)
    if h_match or m_match or s_match:
        h = int(h_match.group(1)) if h_match else 0
        m = int(m_match.group(1)) if m_match else 0
        s = int(s_match.group(1)) if s_match else 0
        return h * 60 + m + s / 60

    # Pure number — assume minutes
    try:
        return float(raw)
    except ValueError:
        return 0.0


# ── Attendance Queries ───────────────────────────────────────────

@router.get("/sessions/{session_id}/attendance")
async def get_session_attendance(session_id: str, _: dict = Depends(require_admin)):
    db = get_db()
    cursor = db.academy_attendance.find({"session_id": session_id}).sort("marked_at", -1)
    docs = await cursor.to_list(500)
    return [_serialize(d) for d in docs]


@router.get("/attendance")
async def get_all_attendance(
    limit: int = Query(100, ge=10, le=500),
    _: dict = Depends(require_admin),
):
    db = get_db()
    pipeline = [
        {"$group": {
            "_id": "$session_id",
            "session_title": {"$first": "$session_title"},
            "total": {"$sum": 1},
            "present": {"$sum": {"$cond": ["$is_present", 1, 0]}},
            "latest": {"$max": "$marked_at"},
        }},
        {"$sort": {"latest": -1}},
        {"$limit": limit},
    ]
    results = await db.academy_attendance.aggregate(pipeline).to_list(limit)
    for r in results:
        r["session_id"] = r.pop("_id")
        if isinstance(r.get("latest"), datetime):
            r["latest"] = r["latest"].isoformat()
    return results


@router.get("/attendance-directory")
async def attendance_directory(_: dict = Depends(require_admin)):
    """Return all data needed for the attendance directory in one call."""
    db = get_db()

    sessions_cursor = db.academy_sessions.find(
        {"status": {"$in": ["completed", "active"]}},
    ).sort("scheduled_date", 1)
    raw_sessions = await sessions_cursor.to_list(200)
    sessions = []
    for s in raw_sessions:
        sessions.append({
            "id": str(s["_id"]),
            "title": s.get("title", ""),
            "department": s.get("department", "all"),
            "scheduled_date": s["scheduled_date"].isoformat() if isinstance(s.get("scheduled_date"), datetime) else s.get("scheduled_date"),
            "status": s.get("status"),
        })

    session_ids = [s["id"] for s in sessions]

    att_cursor = db.academy_attendance.find(
        {"session_id": {"$in": session_ids}},
        {"session_id": 1, "user_id": 1, "is_present": 1},
    )
    attendance = await att_cursor.to_list(50000)

    users_cursor = db.users.find(
        {"role": "candidate", "is_active": {"$ne": False}},
        {"full_name": 1, "email": 1, "employee_id": 1, "department_id": 1},
    ).sort("full_name", 1)
    users = await users_cursor.to_list(1000)

    depts_cursor = db.departments.find({"is_active": {"$ne": False}}, {"name": 1})
    depts = await depts_cursor.to_list(100)

    return {
        "sessions": sessions,
        "attendance": [{"sid": a["session_id"], "uid": a.get("user_id"), "p": a.get("is_present", False)} for a in attendance if a.get("user_id")],
        "users": [{"id": str(u["_id"]), "name": u.get("full_name", ""), "email": u.get("email", ""), "emp_id": u.get("employee_id", ""), "dept_id": u.get("department_id", "")} for u in users],
        "departments": [{"id": str(d["_id"]), "name": d.get("name", "")} for d in depts],
    }


# ══════════════════════════════════════════════════════════════════
# EMPLOYEE ENDPOINTS
# ══════════════════════════════════════════════════════════════════

@router.get("/employee/sessions")
async def employee_list_sessions(user: dict = Depends(get_current_user)):
    """List sessions visible to the current employee (by department or 'all')."""
    db = get_db()
    user_dept = user.get("department_id") or user.get("department")

    dept_name = None
    if user_dept:
        try:
            dept_doc = await db.departments.find_one({"_id": ObjectId(user_dept)}, {"name": 1})
            dept_name = dept_doc.get("name") if dept_doc else None
        except Exception:
            dept_name = user_dept

    if not dept_name and user_dept:
        logger.warning("Could not resolve department for user %s (dept_id=%s)", user.get("full_name"), user_dept)

    query = {"status": {"$in": ["scheduled", "active"]}, "approval_status": "approved"}
    if dept_name:
        query["$or"] = [
            {"department": {"$regex": f"^{re.escape(dept_name)}$", "$options": "i"}},
            {"department": "all"},
        ]
    else:
        pass

    cursor = db.academy_sessions.find(query).sort("scheduled_date", -1)
    docs = await cursor.to_list(50)

    result = []
    for d in docs:
        d = await _auto_expire_session(db, d)
        if d.get("status") in ("completed", "cancelled", "rejected"):
            continue
        s = _serialize(d)
        s.pop("current_code", None)
        s.pop("code_generated_at", None)
        result.append(s)
    return result


@router.get("/employee/my-hosted-sessions")
async def employee_my_hosted_sessions(user: dict = Depends(get_current_user)):
    """Get sessions created by the current user (for host controls)."""
    db = get_db()
    user_id = str(user["_id"])
    cursor = db.academy_sessions.find({
        "created_by": user_id,
        "status": {"$nin": ["cancelled"]},
    }).sort("scheduled_date", -1)
    docs = await cursor.to_list(50)
    result = []
    for d in docs:
        if d.get("status") == "active":
            d = await _auto_expire_session(db, d)
        s = _serialize(d)
        result.append(s)
    return result


@router.post("/employee/mark-attendance")
async def employee_mark_attendance(
    body: AttendanceCodeSubmit,
    user: dict = Depends(get_current_user),
):
    """Employee submits the displayed code to mark attendance."""
    db = get_db()
    try:
        oid = ObjectId(body.session_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid session ID")

    session = await db.academy_sessions.find_one({"_id": oid})
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    if _is_session_expired(session):
        await _auto_expire_session(db, session)
        raise HTTPException(status_code=400, detail="This session has ended. Contact the host or admin if you need attendance correction.")

    if not session.get("attendance_active"):
        raise HTTPException(status_code=400, detail="Attendance is not active for this session")

    now = datetime.utcnow()
    sched = session.get("scheduled_date")
    if sched:
        if now < sched - timedelta(minutes=5):
            raise HTTPException(status_code=400, detail="Session has not started yet. Please wait for the scheduled time.")

    # Check code
    current_code = session.get("current_code", "")
    submitted_code = body.code.strip().upper()

    if submitted_code != current_code:
        raise HTTPException(status_code=400, detail="Invalid code. Please try the latest code displayed by the host.")

    user_id = str(user["_id"])

    # Check if already marked
    existing = await db.academy_attendance.find_one({
        "session_id": body.session_id,
        "user_id": user_id,
    })
    if existing:
        return {"status": "already_marked", "message": "Your attendance is already recorded for this session."}

    # Geofence check — only enforced when the host enabled it for this session
    location_unverified = False
    distance_m = None
    if session.get("geofence_enabled"):
        venue_name = session.get("venue")
        venue_loc = await db.academy_venue_locations.find_one(
            {"venue": {"$regex": f"^{re.escape(venue_name)}$", "$options": "i"}}
        ) if venue_name else None

        if venue_loc:
            radius = venue_loc.get("radius_m", 175)
            geo = _evaluate_geofence(radius, body.lat, body.lng, body.accuracy, venue_loc["lat"], venue_loc["lng"])
            distance_m = geo["distance_m"]
            location_unverified = geo["location_unverified"]
            if not geo["within_radius"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"You appear to be ~{int(distance_m)}m from {venue_name} (must be within {radius}m). Ask the host to mark you present if you're on-site.",
                )
        else:
            location_unverified = True

    try:
        await db.academy_attendance.insert_one({
            "session_id": body.session_id,
            "session_title": session.get("title"),
            "user_id": user_id,
            "user_name": user.get("full_name"),
            "user_email": user.get("email"),
            "is_present": True,
            "source": "code",
            "marked_at": datetime.utcnow(),
            "user_lat": body.lat,
            "user_lng": body.lng,
            "location_accuracy_m": body.accuracy,
            "distance_m": distance_m,
            "location_unverified": location_unverified,
        })
    except DuplicateKeyError:
        # Two submissions raced the "already marked" check above — the other one won.
        return {"status": "already_marked", "message": "Your attendance is already recorded for this session."}

    return {"status": "success", "message": "Attendance marked successfully!"}


@router.get("/employee/my-attendance")
async def employee_my_attendance(user: dict = Depends(get_current_user)):
    """Get current employee's attendance history."""
    db = get_db()
    cursor = db.academy_attendance.find(
        {"user_id": str(user["_id"])}
    ).sort("marked_at", -1)
    docs = await cursor.to_list(100)
    return [_serialize(d) for d in docs]

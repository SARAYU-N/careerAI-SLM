from fastapi import APIRouter, Depends, HTTPException
from typing import Any, Dict
from datetime import datetime
from bson import ObjectId

from app.core.database import get_db
from app.routes.auth import get_current_user, require_admin

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


def _serialize(doc: dict) -> dict:
    doc["id"] = str(doc.pop("_id"))
    if isinstance(doc.get("created_at"), datetime):
        doc["created_at"] = doc["created_at"].isoformat()
    return doc


@router.get("")
async def get_notifications(current_user: dict = Depends(get_current_user)):
    """Return the 50 most-recent notifications for the current user."""
    db = get_db()
    cursor = db["notifications"].find(
        {"user_id": str(current_user["_id"])}
    ).sort("created_at", -1).limit(50)
    docs = await cursor.to_list(50)
    return [_serialize(d) for d in docs]


@router.get("/unread-count")
async def get_unread_count(current_user: dict = Depends(get_current_user)):
    db = get_db()
    count = await db["notifications"].count_documents(
        {"user_id": str(current_user["_id"]), "read": False}
    )
    return {"count": count}


@router.patch("/{notif_id}/read")
async def mark_read(notif_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    try:
        oid = ObjectId(notif_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid notification id")
    await db["notifications"].update_one(
        {"_id": oid, "user_id": str(current_user["_id"])},
        {"$set": {"read": True}}
    )
    return {"status": "ok"}


@router.patch("/read-all/mark")
async def mark_all_read(current_user: dict = Depends(get_current_user)):
    db = get_db()
    await db["notifications"].update_many(
        {"user_id": str(current_user["_id"]), "read": False},
        {"$set": {"read": True}}
    )
    return {"status": "ok"}


@router.post("")
async def create_notification(
    data: Dict[str, Any],
    current_admin: dict = Depends(require_admin)
):
    """Admin sends a notification to one or more users."""
    db = get_db()
    now = datetime.utcnow()

    title = (data.get("title") or "").strip()
    message = (data.get("message") or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="title is required")
    if not message:
        raise HTTPException(status_code=400, detail="message is required")

    user_ids: list = data.get("user_ids") or ([data["user_id"]] if data.get("user_id") else [])
    if not user_ids:
        raise HTTPException(status_code=400, detail="Provide user_id or user_ids")

    created = []
    for uid in user_ids:
        doc = {
            "user_id": uid,
            "type": data.get("type", "admin_message"),
            "category": data.get("category", "general"),
            "priority": data.get("priority", "medium"),
            "title": title,
            "message": message,
            "read": False,
            "created_at": now,
            "action_url": data.get("action_url"),
            "dedup_key": data.get("dedup_key"),
            "metadata": data.get("metadata", {}),
        }
        result = await db["notifications"].insert_one(doc)
        doc["id"] = str(result.inserted_id)
        doc.pop("_id", None)
        doc["created_at"] = now.isoformat()
        created.append(doc)

    return {"status": "ok", "created": len(created), "notifications": created}


@router.delete("/{notif_id}")
async def delete_notification(notif_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    try:
        oid = ObjectId(notif_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid notification id")
    await db["notifications"].delete_one(
        {"_id": oid, "user_id": str(current_user["_id"])}
    )
    return {"status": "ok"}

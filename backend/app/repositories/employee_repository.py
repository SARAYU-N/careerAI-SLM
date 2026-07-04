from motor.motor_asyncio import AsyncIOMotorDatabase
from bson import ObjectId
from typing import Optional, List, Dict, Any
from datetime import datetime
import logging

logger = logging.getLogger(__name__)


class EmployeeRepository:
    def __init__(self, db: AsyncIOMotorDatabase):
        self.db = db
        self.col = db["users"]

    def _serialize(self, doc: Optional[Dict]) -> Optional[Dict]:
        if not doc:
            return None
        doc = dict(doc)
        doc["_id"] = str(doc["_id"])
        doc.pop("password_hash", None)
        return doc

    async def find_by_id(self, user_id: str) -> Optional[Dict]:
        try:
            doc = await self.col.find_one({"_id": ObjectId(user_id)})
            return self._serialize(doc)
        except Exception:
            doc = await self.col.find_one({"employee_id": user_id})
            return self._serialize(doc)

    async def find_by_email(self, email: str) -> Optional[Dict]:
        doc = await self.col.find_one({"email": email})
        return self._serialize(doc)

    async def find_by_name(self, name: str) -> List[Dict]:
        cursor = self.col.find(
            {"full_name": {"$regex": name, "$options": "i"}},
            {"password_hash": 0}
        )
        docs = []
        async for doc in cursor:
            docs.append(self._serialize(doc))
        return docs

    async def search(
        self,
        query: str = "",
        department_id: Optional[str] = None,
        manager_id: Optional[str] = None,
        role: Optional[str] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> List[Dict]:
        filter_q: Dict[str, Any] = {"is_active": True}

        if query:
            filter_q["$or"] = [
                {"full_name": {"$regex": query, "$options": "i"}},
                {"email": {"$regex": query, "$options": "i"}},
                {"employee_id": {"$regex": query, "$options": "i"}},
            ]
        if department_id:
            filter_q["department_id"] = department_id
        if manager_id:
            filter_q["manager_id"] = manager_id
        if role:
            filter_q["role"] = role

        cursor = self.col.find(filter_q, {"password_hash": 0}).skip(skip).limit(limit)
        docs = []
        async for doc in cursor:
            docs.append(self._serialize(doc))
        return docs

    async def find_by_manager(self, manager_id: str) -> List[Dict]:
        cursor = self.col.find(
            {"manager_id": manager_id, "is_active": True},
            {"password_hash": 0}
        )
        docs = []
        async for doc in cursor:
            docs.append(self._serialize(doc))
        return docs

    async def get_old_values(self, user_id: str, fields: List[str]) -> Dict:
        """Capture current field values before an update for audit trail."""
        try:
            projection = {field: 1 for field in fields}
            projection["_id"] = 0
            doc = await self.col.find_one({"_id": ObjectId(user_id)}, projection)
            return doc or {}
        except Exception:
            return {}

    async def update(
        self,
        user_id: str,
        update_data: Dict[str, Any],
    ) -> Optional[Dict]:
        try:
            update_data = dict(update_data)
            update_data["updated_at"] = datetime.utcnow()
            result = await self.col.find_one_and_update(
                {"_id": ObjectId(user_id)},
                {"$set": update_data},
                return_document=True,
            )
            return self._serialize(result)
        except Exception as e:
            logger.error(f"Employee update failed for {user_id}: {e}")
            return None

    async def count(self, filter_q: Optional[Dict] = None) -> int:
        return await self.col.count_documents(filter_q or {"is_active": True})

    async def get_department_roster(self, department_id: str) -> List[Dict]:
        cursor = self.col.find(
            {"department_id": department_id, "is_active": True},
            {"password_hash": 0}
        )
        docs = []
        async for doc in cursor:
            docs.append(self._serialize(doc))
        return docs

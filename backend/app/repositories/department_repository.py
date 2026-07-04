from motor.motor_asyncio import AsyncIOMotorDatabase
from bson import ObjectId
from typing import Optional, List, Dict, Any
from datetime import datetime
import logging

logger = logging.getLogger(__name__)


class DepartmentRepository:
    def __init__(self, db: AsyncIOMotorDatabase):
        self.db = db
        self.col = db["departments"]
        self.users = db["users"]

    def _serialize(self, doc: Optional[Dict]) -> Optional[Dict]:
        if not doc:
            return None
        doc = dict(doc)
        doc["_id"] = str(doc["_id"])
        return doc

    async def get_all(self, include_inactive: bool = False) -> List[Dict]:
        filt = {} if include_inactive else {"is_active": {"$ne": False}}
        cursor = self.col.find(filt).sort("name", 1)
        docs = []
        async for doc in cursor:
            docs.append(self._serialize(doc))
        return docs

    async def get_by_id(self, dept_id: str) -> Optional[Dict]:
        try:
            doc = await self.col.find_one({"_id": ObjectId(dept_id)})
            return self._serialize(doc)
        except Exception:
            return None

    async def get_by_name(self, name: str) -> Optional[Dict]:
        doc = await self.col.find_one(
            {"name": {"$regex": f"^{name}$", "$options": "i"}}
        )
        return self._serialize(doc)

    async def get_headcount(self, dept_id: str) -> int:
        return await self.users.count_documents(
            {"department_id": dept_id, "is_active": True}
        )

    async def get_metrics(self, dept_id: str) -> Dict:
        dept = await self.get_by_id(dept_id)
        if not dept:
            return {"error": "Department not found"}

        headcount = await self.get_headcount(dept_id)
        cursor = self.users.find(
            {"department_id": dept_id, "is_active": True},
            {"full_name": 1, "email": 1, "role": 1, "skills": 1, "_id": 1}
        )
        employees = []
        async for emp in cursor:
            emp["_id"] = str(emp["_id"])
            employees.append(emp)

        role_distribution: Dict[str, int] = {}
        for emp in employees:
            r = emp.get("role", "unknown")
            role_distribution[r] = role_distribution.get(r, 0) + 1

        return {
            "department": dept,
            "headcount": headcount,
            "role_distribution": role_distribution,
            "employees": employees,
        }

    async def create(self, name: str, description: str, created_by: str) -> Dict:
        doc: Dict[str, Any] = {
            "name": name,
            "description": description,
            "is_active": True,
            "created_by": created_by,
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
        }
        result = await self.col.insert_one(doc)
        doc["_id"] = str(result.inserted_id)
        return doc

    async def update(self, dept_id: str, update_data: Dict) -> Optional[Dict]:
        try:
            update_data = dict(update_data)
            update_data["updated_at"] = datetime.utcnow()
            result = await self.col.find_one_and_update(
                {"_id": ObjectId(dept_id)},
                {"$set": update_data},
                return_document=True,
            )
            return self._serialize(result)
        except Exception as e:
            logger.error(f"Department update failed for {dept_id}: {e}")
            return None

    async def get_all_with_headcount(self) -> List[Dict]:
        departments = await self.get_all()
        for dept in departments:
            dept["headcount"] = await self.get_headcount(dept["_id"])
        return departments

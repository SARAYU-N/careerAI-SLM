"""
clean_and_seed.py — Full database reset + seed required accounts.

Removes ALL existing data (users, resumes, analysis, interviews, etc.)
and creates exactly the 6 required accounts.

Run once from the backend/ directory:
    python clean_and_seed.py
"""
import asyncio
import os
from dotenv import load_dotenv

load_dotenv()

import motor.motor_asyncio
import bcrypt
from datetime import datetime

MONGODB_URL = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
DB_NAME     = os.getenv("MONGODB_DB_NAME", "ai_career_platform")

REQUIRED_ACCOUNTS = [
    {"email": "admin@example.com",     "full_name": "Admin User",    "role": "admin",     "password": "password123"},
    {"email": "abhilash@example.com",  "full_name": "Abhilash Thota","role": "candidate", "password": "password123"},
    {"email": "shivani@example.com",   "full_name": "Shivani Marri", "role": "candidate", "password": "password123"},
    {"email": "anagha@example.com",    "full_name": "Anagha Tantry", "role": "candidate", "password": "password123"},
    {"email": "haripriya@example.com", "full_name": "Hari Priya M",  "role": "candidate", "password": "password123"},
    {"email": "sanjit@example.com",    "full_name": "Sanjit Teja T", "role": "candidate", "password": "password123"},
    {"email": "manish@example.com",    "full_name": "Manish Reddy B","role": "candidate", "password": "password123"},
]

COLLECTIONS_TO_WIPE = [
    "users", "resumes", "analysis_results", "job_descriptions",
    "interview_sessions", "learning_paths", "roadmaps",
    "exam_submissions", "exam_assignments", "company_exams",
    "admin_assignments", "audit_logs", "llm_usage",
]


def _hash(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


async def main():
    client = motor.motor_asyncio.AsyncIOMotorClient(MONGODB_URL, serverSelectionTimeoutMS=5000)
    try:
        await client.admin.command("ping")
        print("[OK]  Connected to MongoDB")
    except Exception as e:
        print(f"[ERR]  Cannot connect to MongoDB: {e}")
        return

    db = client[DB_NAME]

    # ── 1. Wipe every collection ──────────────────────────────────────────────
    print("\n[DEL]   Wiping collections…")
    for col in COLLECTIONS_TO_WIPE:
        result = await db[col].delete_many({})
        if result.deleted_count:
            print(f"    {col}: removed {result.deleted_count} document(s)")
        else:
            print(f"    {col}: already empty")

    # ── 2. Create the 6 required accounts ────────────────────────────────────
    print("\n[USER]  Creating required accounts…")
    for acc in REQUIRED_ACCOUNTS:
        doc = {
            "email":      acc["email"],
            "password":   _hash(acc["password"]),
            "full_name":  acc["full_name"],
            "role":       acc["role"],
            "is_active":  True,
            "is_verified": True,
            "skills":     [],
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
            "last_login": None,
        }
        await db["users"].insert_one(doc)
        print(f"    [OK]  {acc['email']}  ({acc['role']})")

    # ── 3. Summary ────────────────────────────────────────────────────────────
    total     = await db["users"].count_documents({})
    admins    = await db["users"].count_documents({"role": "admin"})
    candidates = await db["users"].count_documents({"role": "candidate"})
    print(f"\n[STATS]  Database summary:")
    print(f"    Total users : {total}")
    print(f"    Admins      : {admins}")
    print(f"    Candidates  : {candidates}")
    print("\n[OK]  Done — database is clean and seeded.\n")
    print("Credentials (all passwords: password123):")
    for acc in REQUIRED_ACCOUNTS:
        print(f"  {acc['role']:10}  {acc['email']}")

    client.close()


if __name__ == "__main__":
    asyncio.run(main())

"""
clean_and_seed.py — Full database reset + seed required accounts.

Removes ALL existing data (users, resumes, analysis, interviews, etc.)
and creates exactly the 6 required accounts.

Run once from the backend/ directory:
    python clean_and_seed.py
"""
import asyncio
import os
import secrets
from dotenv import load_dotenv

load_dotenv()

import motor.motor_asyncio
import bcrypt
from datetime import datetime

MONGODB_URL = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
DB_NAME     = os.getenv("MONGODB_DB_NAME", "ai_career_platform")

REQUIRED_ACCOUNTS = [
    {"email": "admin@example.com",              "full_name": "Admin User",     "role": "admin",     "password": "password123"},
    {"email": "Thota.maintainer@example.com",      "full_name": "Sarayu Thota", "role": "candidate"},
    {"email": "Shivani.M@example.com",           "full_name": "Shivani Marri",  "role": "candidate"},
    {"email": "Anagha.Tantry@example.com",       "full_name": "Anagha Tantry",  "role": "candidate"},
    {"email": "HariPriya.M@example.com",         "full_name": "Hari Priya M",   "role": "candidate"},
    {"email": "Sanjit.Tummalapalli@example.com", "full_name": "Sanjit Teja T",  "role": "candidate"},
    {"email": "manish.Bowrampet@example.com",    "full_name": "Manish Reddy B", "role": "candidate"},
]


def _temp_password(length: int = 12) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%"
    return "".join(secrets.choice(alphabet) for _ in range(length))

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

    # ── 2. Create required accounts ───────────────────────────────────────────
    print("\n[USER]  Creating required accounts…")
    issued = []
    for acc in REQUIRED_ACCOUNTS:
        is_admin = acc["role"] == "admin"
        plain = acc.get("password") or _temp_password()
        doc = {
            "email":      acc["email"].lower(),
            "password":   _hash(plain),
            "full_name":  acc["full_name"],
            "role":       acc["role"],
            "is_active":  True,
            "is_verified": True,
            "must_change_password": not is_admin,
            "skills":     [],
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
            "last_login": None,
        }
        await db["users"].insert_one(doc)
        issued.append({"email": acc["email"].lower(), "password": plain, "role": acc["role"]})
        print(f"    [OK]  {acc['email'].lower()}  ({acc['role']})")

    # ── 3. Summary ────────────────────────────────────────────────────────────
    total     = await db["users"].count_documents({})
    admins    = await db["users"].count_documents({"role": "admin"})
    candidates = await db["users"].count_documents({"role": "candidate"})
    print(f"\n[STATS]  Database summary:")
    print(f"    Total users : {total}")
    print(f"    Admins      : {admins}")
    print(f"    Candidates  : {candidates}")
    print("\n[OK]  Done — database is clean and seeded.\n")
    print("Temporary credentials (candidates must change via email OTP on first login):")
    for cred in issued:
        print(f"  {cred['role']:10}  {cred['email']:40}  {cred['password']}")

    client.close()


if __name__ == "__main__":
    asyncio.run(main())

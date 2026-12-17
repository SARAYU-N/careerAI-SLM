"""
Seed Script: Creates the required accounts and migrates old @example.com emails.
Run: python seed_accounts.py

New candidate accounts get a unique temporary password and must_change_password=True.
Credentials for newly created users are printed at the end (share securely).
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
DB_NAME = os.getenv("MONGODB_DB_NAME", "ai_career_platform")

ACCOUNTS = [
    {"email": "admin@example.com",              "full_name": "Admin User",       "role": "admin",     "password": "password123", "old_email": None},
    {"email": "Thota.maintainer@example.com",      "full_name": "Sarayu Thota",   "role": "candidate", "password": None,         "old_email": "maintainer@example.com"},
    {"email": "Shivani.M@example.com",           "full_name": "Shivani Marri",    "role": "candidate", "password": None,         "old_email": "shivani@example.com"},
    {"email": "Anagha.Tantry@example.com",       "full_name": "Anagha Tantry",    "role": "candidate", "password": None,         "old_email": "anagha@example.com"},
    {"email": "HariPriya.M@example.com",         "full_name": "Hari Priya M",     "role": "candidate", "password": None,         "old_email": "haripriya@example.com"},
    {"email": "Sanjit.Tummalapalli@example.com", "full_name": "Sanjit Teja T",    "role": "candidate", "password": None,         "old_email": "sanjit@example.com"},
    {"email": "manish.Bowrampet@example.com",    "full_name": "Manish Reddy B",   "role": "candidate", "password": None,         "old_email": "manish@example.com"},
]

DEMO_EMAILS = [
    "priya@demo.com", "arjun@demo.com", "sneha@demo.com", "rahul@demo.com",
    "divya@demo.com", "vikram@demo.com", "ananya@demo.com", "karan@demo.com",
    "demo@example.com", "test@example.com",
]


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def generate_temp_password(length: int = 12) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%"
    return "".join(secrets.choice(alphabet) for _ in range(length))


async def main():
    client = motor.motor_asyncio.AsyncIOMotorClient(MONGODB_URL, serverSelectionTimeoutMS=5000)
    try:
        await client.admin.command("ping")
        print("✅ Connected to MongoDB")
    except Exception as e:
        print(f"❌ Cannot connect to MongoDB: {e}")
        return

    db = client[DB_NAME]
    issued_credentials = []

    # 1. Remove known demo accounts
    demo_result = await db["users"].delete_many({"email": {"$in": DEMO_EMAILS}})
    print(f"🗑️  Removed {demo_result.deleted_count} demo account(s)")

    # 2. Upsert required accounts (migrate old @example.com → @example.com when present)
    for acc in ACCOUNTS:
        email = acc["email"].lower()
        old_email = (acc.get("old_email") or "").lower() or None
        existing = await db["users"].find_one({"email": email})
        if not existing and old_email:
            existing = await db["users"].find_one({"email": old_email})

        is_admin = acc["role"] == "admin"

        if existing:
            updates = {
                "email": email,
                "role": acc["role"],
                "is_active": True,
                "updated_at": datetime.utcnow(),
            }
            # Roll out forced email-OTP password change for non-admins
            if not is_admin:
                updates["must_change_password"] = True
            await db["users"].update_one({"_id": existing["_id"]}, {"$set": updates})
            if old_email and existing.get("email") == old_email:
                print(f"📧 Migrated email: {old_email} → {email} ({acc['role']})")
            else:
                print(f"🔄 Updated existing: {email} ({acc['role']})")
        else:
            plain = acc["password"] or generate_temp_password()
            doc = {
                "email": email,
                "password": hash_password(plain),
                "full_name": acc["full_name"],
                "role": acc["role"],
                "is_active": True,
                "is_verified": True,
                "must_change_password": not is_admin,
                "skills": [],
                "created_at": datetime.utcnow(),
                "updated_at": datetime.utcnow(),
                "last_login": None,
                "xp": 0,
                "level": 1,
            }
            await db["users"].insert_one(doc)
            issued_credentials.append({"email": email, "password": plain, "role": acc["role"]})
            print(f"✅ Created: {email} ({acc['role']})")

    # 3. Summary
    total = await db["users"].count_documents({})
    admin_count = await db["users"].count_documents({"role": "admin"})
    user_count = await db["users"].count_documents({"role": "candidate"})
    print(f"\n📊 Database Summary:")
    print(f"   Total users: {total}")
    print(f"   Admins:      {admin_count}")
    print(f"   Candidates:  {user_count}")

    if issued_credentials:
        print("\n🔐 Temporary credentials (share securely — users must change on first login):")
        for cred in issued_credentials:
            print(f"   {cred['role']:10}  {cred['email']:40}  {cred['password']}")
    else:
        print("\nℹ️  No new accounts created. Existing candidates flagged must_change_password=True.")

    print("\n✅ Seed complete!")
    client.close()


if __name__ == "__main__":
    asyncio.run(main())

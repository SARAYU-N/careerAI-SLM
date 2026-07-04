"""
Seed Script: Creates exactly the 6 required accounts and wipes any other seeded/demo data.
Run ONCE: python seed_accounts.py
"""

import asyncio
import os
from dotenv import load_dotenv
load_dotenv()

import motor.motor_asyncio
import bcrypt
from datetime import datetime

MONGODB_URL = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
DB_NAME = os.getenv("MONGODB_DB_NAME", "ai_career_platform")

ACCOUNTS = [
    {"email": "admin@example.com",     "full_name": "Admin User",    "role": "admin",     "password": "password123"},
    {"email": "abhilash@example.com",  "full_name": "Abhilash Thota","role": "candidate", "password": "password123"},
    {"email": "shivani@example.com",   "full_name": "Shivani Marri", "role": "candidate", "password": "password123"},
    {"email": "anagha@example.com",    "full_name": "Anagha Tantry", "role": "candidate", "password": "password123"},
    {"email": "haripriya@example.com", "full_name": "Hari Priya M",  "role": "candidate", "password": "password123"},
    {"email": "sanjit@example.com",    "full_name": "Sanjit Teja T", "role": "candidate", "password": "password123"},
    {"email": "manish@example.com",    "full_name": "Manish Reddy B","role": "candidate", "password": "password123"},
]

DEMO_EMAILS = [
    "priya@demo.com", "arjun@demo.com", "sneha@demo.com", "rahul@demo.com",
    "divya@demo.com", "vikram@demo.com", "ananya@demo.com", "karan@demo.com",
    "demo@example.com", "test@example.com",
]

def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


async def main():
    client = motor.motor_asyncio.AsyncIOMotorClient(MONGODB_URL, serverSelectionTimeoutMS=5000)
    try:
        await client.admin.command("ping")
        print("✅ Connected to MongoDB")
    except Exception as e:
        print(f"❌ Cannot connect to MongoDB: {e}")
        return

    db = client[DB_NAME]

    # 1. Remove known demo accounts
    demo_result = await db["users"].delete_many({"email": {"$in": DEMO_EMAILS}})
    print(f"🗑️  Removed {demo_result.deleted_count} demo account(s)")

    # 2. Upsert our 6 required accounts
    for acc in ACCOUNTS:
        existing = await db["users"].find_one({"email": acc["email"]})
        if existing:
            # Only fix role and active status — preserve any manually-edited full_name
            await db["users"].update_one(
                {"email": acc["email"]},
                {"$set": {
                    "role": acc["role"],
                    "is_active": True,
                    "updated_at": datetime.utcnow(),
                }}
            )
            print(f"🔄 Updated existing: {acc['email']} ({acc['role']})")
        else:
            doc = {
                "email": acc["email"],
                "password": hash_password(acc["password"]),
                "full_name": acc["full_name"],
                "role": acc["role"],
                "is_active": True,
                "is_verified": True,
                "skills": [],
                "created_at": datetime.utcnow(),
                "updated_at": datetime.utcnow(),
                "last_login": None,
                "xp": 0,
                "level": 1,
            }
            await db["users"].insert_one(doc)
            print(f"✅ Created: {acc['email']} ({acc['role']})")

    # 3. Summary
    total = await db["users"].count_documents({})
    admin_count = await db["users"].count_documents({"role": "admin"})
    user_count = await db["users"].count_documents({"role": "candidate"})
    print(f"\n📊 Database Summary:")
    print(f"   Total users: {total}")
    print(f"   Admins:      {admin_count}")
    print(f"   Candidates:  {user_count}")
    print("\n✅ Seed complete!")

    client.close()


if __name__ == "__main__":
    asyncio.run(main())

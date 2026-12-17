"""
One-shot: rename seeded @example.com emails to @relanto.ai and set must_change_password.
Does not print or change passwords.
Run: python migrate_emails.py
"""

import asyncio
import os
from datetime import datetime

from dotenv import load_dotenv

load_dotenv()

import motor.motor_asyncio

MONGODB_URL = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
DB_NAME = os.getenv("MONGODB_DB_NAME", "ai_career_platform")

MIGRATIONS = [
    ("abhilash@example.com", "thota.abhilash@relanto.ai", "Abhilash Thota"),
    ("shivani@example.com", "shivani.m@relanto.ai", "Shivani Marri"),
    ("anagha@example.com", "anagha.tantry@relanto.ai", "Anagha Tantry"),
    ("haripriya@example.com", "haripriya.m@relanto.ai", "Hari Priya M"),
    ("sanjit@example.com", "sanjit.tummalapalli@relanto.ai", "Sanjit Teja T"),
    ("manish@example.com", "manish.bowrampet@relanto.ai", "Manish Reddy B"),
]


async def main():
    client = motor.motor_asyncio.AsyncIOMotorClient(MONGODB_URL, serverSelectionTimeoutMS=5000)
    await client.admin.command("ping")
    db = client[DB_NAME]
    print(f"Connected to DB: {DB_NAME}")

    for old_email, new_email, full_name in MIGRATIONS:
        existing_new = await db["users"].find_one({"email": new_email})
        existing_old = await db["users"].find_one({"email": old_email})

        if existing_new:
            await db["users"].update_one(
                {"_id": existing_new["_id"]},
                {"$set": {"must_change_password": True, "is_active": True, "updated_at": datetime.utcnow()}},
            )
            print(f"OK already migrated: {new_email}")
            continue

        if existing_old:
            await db["users"].update_one(
                {"_id": existing_old["_id"]},
                {
                    "$set": {
                        "email": new_email,
                        "must_change_password": True,
                        "is_active": True,
                        "updated_at": datetime.utcnow(),
                    }
                },
            )
            print(f"Migrated: {old_email} -> {new_email}")
            continue

        # Create with known demo password if neither exists (local testing only)
        import bcrypt

        plain = "password123"
        hashed = bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
        await db["users"].insert_one(
            {
                "email": new_email,
                "password": hashed,
                "full_name": full_name,
                "role": "candidate",
                "is_active": True,
                "is_verified": True,
                "must_change_password": True,
                "skills": [],
                "created_at": datetime.utcnow(),
                "updated_at": datetime.utcnow(),
                "last_login": None,
            }
        )
        print(f"Created missing account: {new_email}")

    print("Done.")
    client.close()


if __name__ == "__main__":
    asyncio.run(main())

import asyncio
import os
from dotenv import load_dotenv
import motor.motor_asyncio

load_dotenv()

MONGODB_URL = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
DB_NAME = os.getenv("MONGODB_DB_NAME", "ai_career_platform")

async def main():
    client = motor.motor_asyncio.AsyncIOMotorClient(MONGODB_URL)
    print(f"Connecting to MongoDB at {MONGODB_URL}...")
    try:
        await client.admin.command("ping")
        print("Connected successfully!")
        
        print(f"Dropping database: {DB_NAME}...")
        await client.drop_database(DB_NAME)
        print("Database dropped successfully! All collections are now completely empty.")
    except Exception as e:
        print(f"Error dropping database: {e}")
    finally:
        client.close()

if __name__ == "__main__":
    asyncio.run(main())

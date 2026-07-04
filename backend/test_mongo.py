import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
import os
from dotenv import load_dotenv

async def test_mongo():
    load_dotenv()
    url = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
    print(f"Connecting to {url}...")
    try:
        client = AsyncIOMotorClient(url, serverSelectionTimeoutMS=5000)
        await client.admin.command('ping')
        print("Ping successful!")
    except Exception as e:
        print(f"Ping failed: {e}")

if __name__ == "__main__":
    asyncio.run(test_mongo())

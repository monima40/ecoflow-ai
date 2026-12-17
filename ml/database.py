
import os
from pathlib import Path
from dotenv import load_dotenv
from pymongo import MongoClient

# Load environment variables
env_path = Path(__file__).with_name(".env")
load_dotenv(env_path)

MONGODB_URI = os.getenv("MONGODB_URI")
DB_NAME = os.getenv("DB_NAME")

if not MONGODB_URI or not DB_NAME:
    raise ValueError("MongoDB settings are missing in .env")

client = MongoClient(
    MONGODB_URI,
    serverSelectionTimeoutMS=10000
)

try:
    # Test connection
    client.admin.command("ping")
    print("MongoDB connected successfully!")

    # Select database
    db = client[DB_NAME]
    print("\nDatabase:", DB_NAME)

    # Select waterreadings collection
    collection = db["waterreadings"]

    # Count documents
    total = collection.count_documents({})
    print("\nTotal water readings:", total)

    # Show one sample document
    sample = collection.find_one({}, {"_id": 0})

    print("\nSample water reading:")
    print(sample)

except Exception as e:
    print("Error:", e)

finally:
    client.close()

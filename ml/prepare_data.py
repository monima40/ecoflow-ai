
import os
import pandas as pd
from pathlib import Path
from dotenv import load_dotenv
from pymongo import MongoClient

# Load environment variables
env_path = Path(__file__).with_name(".env")
load_dotenv(env_path)

MONGODB_URI = os.getenv("MONGODB_URI")
DB_NAME = os.getenv("DB_NAME")

# Connect to MongoDB
client = MongoClient(
    MONGODB_URI,
    serverSelectionTimeoutMS=10000
)

try:
    client.admin.command("ping")
    print("MongoDB connected successfully!")

    db = client[DB_NAME]
    collection = db["waterreadings"]

    # Retrieve water-quality readings
    readings = list(collection.find(
        {},
        {
            "_id": 0,
            "ph": 1,
            "temperature": 1,
            "turbidity": 1,
            "recordedAt": 1
        }
    ))

    if not readings:
        raise ValueError("No water readings found!")

    # Convert MongoDB data into DataFrame
    df = pd.DataFrame(readings)

    # Keep required columns
    required_columns = [
        "ph",
        "temperature",
        "turbidity"
    ]

    # Convert values to numeric
    for column in required_columns:
        df[column] = pd.to_numeric(
            df[column], errors="coerce"
        )

    # Remove missing and infinite values
    import numpy as np

    df.replace([np.inf, -np.inf], np.nan, inplace=True)
    df.dropna(subset=required_columns, inplace=True)

    # Save cleaned dataset
    output_dir = Path(__file__).with_name("dataset")
    output_dir.mkdir(exist_ok=True)

    output_file = output_dir / "water_quality.csv"

    df.to_csv(output_file, index=False)

    print("\nData preparation completed!")
    print("Total cleaned readings:", len(df))
    print("Saved to:", output_file)

    print("\nDataset preview:")
    print(df.head())

except Exception as e:
    print("Error:", e)

finally:
    client.close()

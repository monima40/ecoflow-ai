"""Clean the historical research CSV into a separate processed copy.

The original raw file is never modified. Only rows missing the three model
features or exact duplicates are dropped; unusual environmental readings are
kept. ``wqi`` and ``pollution_label`` are metadata for research analysis and are
NOT Isolation Forest input features.
"""

import pandas as pd
from pathlib import Path

# Project paths
BASE_DIR = Path(__file__).resolve().parent
RAW_FILE = BASE_DIR / "datasets" / "raw" / "Water quality.csv"
OUTPUT_DIR = BASE_DIR / "datasets" / "processed"
OUTPUT_FILE = OUTPUT_DIR / "research_water_quality.csv"

# Load original dataset. The source file is UTF-8; an explicit encoding avoids
# garbled degree symbols such as "Temp (□C)" on Windows.
df = pd.read_csv(RAW_FILE, encoding="utf-8-sig")

# Standardize column names
df.columns = (
    df.columns
    .str.replace("\n", " ", regex=False)
    .str.strip()
)

# Rename important columns
df = df.rename(columns={
    "Temp (°C)": "temperature",
    "pH": "ph",
    "Turbidity (NTU)": "turbidity",
    "River/Stream": "river",
    "Pollution_Label": "pollution_label",
    "WQI": "wqi"
})

# Select useful features and metadata
selected_columns = [
    "Date",
    "river",
    "Location",
    "ph",
    "temperature",
    "turbidity",
    "wqi",
    "pollution_label",
    "Season"
]

missing_columns = [column for column in selected_columns if column not in df.columns]
if missing_columns:
    raise ValueError(
        "Research dataset is missing expected column(s): "
        + ", ".join(missing_columns)
    )

df = df[selected_columns].copy()

# Convert numeric features safely
numeric_columns = ["ph", "temperature", "turbidity", "wqi"]

for column in numeric_columns:
    df[column] = pd.to_numeric(df[column], errors="coerce")

# Remove rows missing the three model features
df = df.dropna(subset=["ph", "temperature", "turbidity"])

# Remove exact duplicate records
df = df.drop_duplicates()

# Standardize season spelling
df["Season"] = (
    df["Season"]
    .str.strip()
    .str.lower()
    .str.replace("-", " ", regex=False)
    .str.replace(r"\s+", " ", regex=True)
    .str.title()
)

# Create output folder
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# Save cleaned copy
df.to_csv(OUTPUT_FILE, index=False)

print("RESEARCH DATASET CLEANING COMPLETE")
print("==================================")
original_rows = len(pd.read_csv(RAW_FILE, encoding="utf-8-sig"))
print("Original rows:", original_rows)
print("Cleaned rows:", len(df))
print("Removed rows:", original_rows - len(df))
print("Output:", OUTPUT_FILE)
print("\nMissing values:")
print(df.isnull().sum().to_string())
print("\nFeature summary:")
print(df[["ph", "temperature", "turbidity"]].describe().round(2))

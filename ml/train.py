
import pandas as pd
import numpy as np
import joblib

from pathlib import Path
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

# Project paths
BASE_DIR = Path(__file__).parent
DATASET_DIR = BASE_DIR / "dataset"

DATASET_DIR.mkdir(exist_ok=True)

DATA_FILE = DATASET_DIR / "simulated_water_quality.csv"
MODEL_FILE = BASE_DIR / "model.pkl"

# Generate simulated development data
np.random.seed(42)

normal_data = pd.DataFrame({
    "ph": np.random.normal(7.0, 0.35, 500),
    "temperature": np.random.normal(29.0, 2.0, 500),
    "turbidity": np.random.normal(15.0, 4.0, 500)
})

# Keep simulated values within reasonable development ranges
normal_data["ph"] = normal_data["ph"].clip(6.0, 8.5)
normal_data["temperature"] = normal_data["temperature"].clip(20, 35)
normal_data["turbidity"] = normal_data["turbidity"].clip(1, 30)

# Save simulated data separately
normal_data.to_csv(DATA_FILE, index=False)

print("Simulated training data created:", len(normal_data))

# Select ML features
features = ["ph", "temperature", "turbidity"]
X = normal_data[features]

# Scale the features
scaler = StandardScaler()
X_scaled = scaler.fit_transform(X)

# Create Isolation Forest model
model = IsolationForest(
    n_estimators=200,
    contamination=0.05,
    random_state=42
)

# Train the model
model.fit(X_scaled)

# Save model and scaler together
joblib.dump({
    "model": model,
    "scaler": scaler,
    "features": features
}, MODEL_FILE)

print("\nModel training completed!")
print("Algorithm: Isolation Forest")
print("Training readings:", len(X))
print("Estimated contamination:", "5%")
print("Model saved to:", MODEL_FILE)

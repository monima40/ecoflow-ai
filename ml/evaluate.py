
import joblib
import pandas as pd
import numpy as np

from pathlib import Path
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix,
    classification_report
)

# Locate trained model
BASE_DIR = Path(__file__).parent
MODEL_FILE = BASE_DIR / "model.pkl"

# Load model and scaler
saved_data = joblib.load(MODEL_FILE)

model = saved_data["model"]
scaler = saved_data["scaler"]
features = saved_data["features"]

# Generate synthetic test readings
np.random.seed(100)

# Normal readings
normal = pd.DataFrame({
    "ph": np.random.normal(7.0, 0.35, 200),
    "temperature": np.random.normal(29.0, 2.0, 200),
    "turbidity": np.random.normal(15.0, 4.0, 200)
})

# Extreme readings
abnormal = pd.DataFrame({
    "ph": np.random.choice([2.5, 3.0, 11.5, 12.0], 50),
    "temperature": np.random.choice([5, 45, 50], 50),
    "turbidity": np.random.choice([80, 100, 150], 50)
})

# Combine test data
X_test = pd.concat(
    [normal, abnormal],
    ignore_index=True
)

# Expected labels:
# 1 = Normal
# -1 = Abnormal
y_true = np.array([1] * 200 + [-1] * 50)

# Scale test readings
X_scaled = scaler.transform(X_test[features])

# Predict using Isolation Forest
y_pred = model.predict(X_scaled)

# Convert predictions to binary labels
y_true_binary = (y_true == -1).astype(int)
y_pred_binary = (y_pred == -1).astype(int)

# Calculate metrics
print("\nECOFLOW AI - MODEL EVALUATION")
print("=" * 40)

print("Total test readings:", len(X_test))
print("Expected normal readings:", 200)
print("Expected abnormal readings:", 50)

print("\nAccuracy:",
      round(accuracy_score(y_true_binary, y_pred_binary), 4))

print("Precision:",
      round(precision_score(y_true_binary, y_pred_binary, zero_division=0), 4))

print("Recall:",
      round(recall_score(y_true_binary, y_pred_binary, zero_division=0), 4))

print("F1 Score:",
      round(f1_score(y_true_binary, y_pred_binary, zero_division=0), 4))

print("\nConfusion Matrix:")
print(confusion_matrix(y_true_binary, y_pred_binary))

print("\nClassification Report:")
print(classification_report(
    y_true_binary,
    y_pred_binary,
    target_names=["Normal", "Abnormal"],
    zero_division=0
))

print("Evaluation completed!")


import joblib
import pandas as pd
from pathlib import Path

# Load trained model components
BASE_DIR = Path(__file__).parent
MODEL_FILE = BASE_DIR / "model_improved.pkl"

saved_data = joblib.load(MODEL_FILE)

model = saved_data["model"]
scaler = saved_data["scaler"]
features = saved_data["features"]


def predict_water_quality(ph, temperature, turbidity):

    # Arrange sensor readings in training feature order
    values = {
        "ph": ph,
        "temperature": temperature,
        "turbidity": turbidity
    }

    reading = pd.DataFrame(
        [[values[feature] for feature in features]],
        columns=features
    )

    # Scale input
    reading_scaled = scaler.transform(reading)

    # Detect anomaly
    prediction = int(model.predict(reading_scaled)[0])

    # Calculate anomaly score
    score = float(model.decision_function(reading_scaled)[0])

    status = "NORMAL" if prediction == 1 else "POTENTIAL ANOMALY"

    return {
        "ph": ph,
        "temperature": temperature,
        "turbidity": turbidity,
        "status": status,
        "prediction": prediction,
        "anomaly_score": round(score, 4),
        "model": "Isolation Forest"
    }

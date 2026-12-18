
import math
import sys
from pathlib import Path

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

# Make the project root available for importing the ML package.
PROJECT_ROOT = Path(__file__).resolve().parents[2]

if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from ml.risk_engine import assess_water_quality


app = FastAPI(
    title="EcoFlow AI ML Service",
    description="Water quality anomaly analysis service",
    version="1.0.0"
)


class WaterReading(BaseModel):
    ph: float
    temperature: float
    turbidity: float


@app.get("/")
def home():
    return {
        "message": "EcoFlow AI ML Service is running!"
    }


@app.post("/predict")
def predict(reading: WaterReading):

    result = assess_water_quality(
        ph=reading.ph,
        temperature=reading.temperature,
        turbidity=reading.turbidity
    )

    # Do not treat the risk engine's error fallback as a valid prediction.
    if (
        result["ml_anomaly_status"] == "UNKNOWN"
        or result["anomaly_score"] is None
    ):
        raise HTTPException(
            status_code=500,
            detail="Water quality assessment could not be completed."
        )

    anomaly_score = float(result["anomaly_score"])

    if not math.isfinite(anomaly_score):
        raise HTTPException(
            status_code=500,
            detail="The model returned an invalid anomaly score."
        )

    # ML anomaly detection is separate from threshold-based risk.
    is_anomaly = (
        result["ml_anomaly_status"] == "POTENTIAL ANOMALY"
    )

    severity_mapping = {
        "NORMAL": "Normal",
        "WARNING": "Warning",
        "CRITICAL": "Critical"
    }

    severity = severity_mapping.get(
        result["overall_risk_level"]
    )

    if severity is None:
        raise HTTPException(
            status_code=500,
            detail="Invalid risk severity returned by the risk engine."
        )

    parameters = [
        name
        for name, assessment in result["threshold_results"].items()
        if assessment["level"] != "NORMAL"
    ]

    if is_anomaly:
        parameters.append("ML anomaly")

    explanations = result["alert_messages"][:]

    if not explanations:
        explanations.append(
            "No ML anomaly detected and all readings are within "
            "the configured demo thresholds."
        )

    explanations.extend(result["recommended_operator_actions"])

    if result["threshold_configuration"]["source"].startswith("DEMO ONLY"):
        explanations.append(
            "Warning: threshold values are for demonstration only, "
            "not verified regulatory limits."
        )

    return {
        "is_anomaly": is_anomaly,
        "anomaly_score": anomaly_score,
        "severity": severity,
        "parameters": parameters,
        "explanation": " ".join(explanations)
    }

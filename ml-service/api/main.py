
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(
    title="EcoFlow AI ML Service",
    description="Water quality anomaly analysis service",
    version="1.0.0"
)


# Expected water quality reading
class WaterReading(BaseModel):
    ph: float
    temperature: float
    turbidity: float


# Health check endpoint
@app.get("/")
def home():
    return {
        "message": "EcoFlow AI ML Service is running!"
    }


# Temporary prediction endpoint
@app.post("/predict")
def predict(reading: WaterReading):
    return {
        "is_anomaly": False,
        "anomaly_score": 0.0,
        "severity": "Normal",
        "parameters": [],
        "explanation": "Temporary mock prediction. ML model integration is pending."
    }

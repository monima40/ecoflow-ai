
from fastapi import FastAPI
from pydantic import BaseModel, Field

from predict import predict_water_quality
from risk_engine import assess_water_quality

app = FastAPI(
    title="EcoFlow AI",
    description="AI-powered Water Quality Monitoring API",
    version="1.0"
)


class WaterQuality(BaseModel):
    ph: float
    temperature: float
    turbidity: float


@app.get("/")
def home():
    return {
        "message": "EcoFlow AI ML API is running!",
        "model": "Isolation Forest"
    }


@app.post("/predict")
def predict(data: WaterQuality):

    return predict_water_quality(
        ph=data.ph,
        temperature=data.temperature,
        turbidity=data.turbidity
    )


@app.post("/risk-assessment")
def risk_assessment(data: WaterQuality):
    return assess_water_quality(
        ph=data.ph,
        temperature=data.temperature,
        turbidity=data.turbidity
    )

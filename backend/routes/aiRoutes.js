
const express = require("express");
const router = express.Router();

const ML_SERVICE_URL =
  process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";

// Analyze water quality using the Python ML service
router.post("/analyze", async (req, res) => {
  try {
    const { ph, temperature, turbidity } = req.body;

    if (
      typeof ph !== "number" ||
      typeof temperature !== "number" ||
      typeof turbidity !== "number"
    ) {
      return res.status(400).json({
        message: "Valid numeric pH, temperature, and turbidity values are required."
      });
    }

    const response = await fetch(`${ML_SERVICE_URL}/predict`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        ph,
        temperature,
        turbidity
      })
    });

    const prediction = await response.json();

    if (!response.ok) {
      return res.status(502).json({
        message: "ML service returned an error.",
        details: prediction
      });
    }

    res.json({
      success: true,
      prediction
    });

  } catch (error) {
    console.error("AI analysis error:", error.message);

    res.status(503).json({
      message: "Could not connect to the Python ML service."
    });
  }
});

module.exports = router;

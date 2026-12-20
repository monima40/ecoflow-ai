const express = require("express");
const mongoose = require("mongoose");

const AIAnalysis = require("../models/AIAnalysis");
const WaterReading = require("../models/WaterReading");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();

const ML_SERVICE_URL =
  process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";

const configuredTimeout = Number(process.env.ML_SERVICE_TIMEOUT_MS || 10000);
const ML_SERVICE_TIMEOUT_MS =
  Number.isFinite(configuredTimeout) && configuredTimeout > 0
    ? configuredTimeout
    : 10000;

const canAnalyze = [
  "ETP Operator",
  "ETP Supervisor",
  "System Administrator"
];

const canViewAI = [
  "ETP Operator",
  "ETP Supervisor",
  "Factory Manager",
  "System Administrator"
];

const parsePagination = (query) => {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);

  if (
    !Number.isInteger(page) ||
    !Number.isInteger(limit) ||
    page < 1 ||
    limit < 1
  ) {
    return null;
  }

  return {
    page,
    limit: Math.min(limit, 100)
  };
};

const parsePredictionResponse = async (response) => {
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }

  try {
    const text = await response.text();
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const isValidPrediction = (prediction) =>
  prediction !== null &&
  typeof prediction === "object" &&
  !Array.isArray(prediction) &&
  typeof prediction.is_anomaly === "boolean" &&
  typeof prediction.anomaly_score === "number" &&
  Number.isFinite(prediction.anomaly_score) &&
  ["Normal", "Warning", "Critical"].includes(prediction.severity) &&
  Array.isArray(prediction.parameters) &&
  prediction.parameters.every((item) => typeof item === "string") &&
  typeof prediction.explanation === "string";

// POST /api/ai/analyze
// Analyze a reading and save the prediction.
router.post(
  "/analyze",
  protect,
  authorize(...canAnalyze),
  async (req, res) => {
    try {
      const { ph, temperature, turbidity, readingId, source } = req.body;

      if (
        typeof ph !== "number" ||
        !Number.isFinite(ph) ||
        typeof temperature !== "number" ||
        !Number.isFinite(temperature) ||
        typeof turbidity !== "number" ||
        !Number.isFinite(turbidity)
      ) {
        return res.status(400).json({
          message: "Valid numeric pH, temperature and turbidity are required."
        });
      }

      if (ph < 0 || ph > 14 || temperature < -10 ||
          temperature > 100 || turbidity < 0) {
        return res.status(400).json({
          message: "One or more water-quality values are outside the allowed range."
        });
      }

      if (
        source !== undefined &&
        !["manual", "simulated", "sensor"].includes(source)
      ) {
        return res.status(400).json({
          message: "Invalid reading source."
        });
      }

      let linkedReading = null;

      if (readingId !== undefined && readingId !== null) {
        if (!mongoose.isValidObjectId(readingId)) {
          return res.status(400).json({
            message: "Invalid readingId."
          });
        }

        linkedReading = await WaterReading.findOne({
          _id: readingId,
          factoryId: req.user.factoryId
        });

        if (!linkedReading) {
          return res.status(404).json({
            message: "Water reading not found in your factory."
          });
        }

        const sameValues =
          ph === linkedReading.ph &&
          temperature === linkedReading.temperature &&
          turbidity === linkedReading.turbidity;

        if (!sameValues) {
          return res.status(400).json({
            message: "Submitted readings do not match the linked water reading."
          });
        }

        if (source !== undefined && source !== linkedReading.source) {
          return res.status(400).json({
            message: "Reading source does not match the linked water reading."
          });
        }
      }

      let response;
      try {
        response = await fetch(`${ML_SERVICE_URL}/predict`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ ph, temperature, turbidity }),
          signal: AbortSignal.timeout(ML_SERVICE_TIMEOUT_MS)
        });
      } catch (fetchError) {
        const timeout = fetchError?.name === "TimeoutError" || fetchError?.name === "AbortError";
        console.error("ML service request error:", fetchError.message);

        return res.status(timeout ? 504 : 503).json({
          message: timeout
            ? "The prediction service took too long to respond."
            : "Could not connect to the prediction service."
        });
      }

      const prediction = await parsePredictionResponse(response);

      if (!response.ok) {
        console.error("ML service returned an error response.", {
          status: response.status,
          hasPrediction: prediction !== null
        });

        return res.status(502).json({
          message: "Prediction service returned an error."
        });
      }

      if (!isValidPrediction(prediction)) {
        console.error("ML service returned an invalid prediction format.");

        return res.status(502).json({
          message: "Prediction service returned an invalid response."
        });
      }

      const analysis = await AIAnalysis.create({
        factoryId: req.user.factoryId,
        readingId: linkedReading?._id || null,
        analyzedBy: req.user._id,
        ph,
        temperature,
        turbidity,
        isAnomaly: prediction.is_anomaly,
        anomalyScore: prediction.anomaly_score,
        severity: prediction.severity,
        parameters: prediction.parameters,
        explanation: prediction.explanation,
        source: linkedReading?.source || source || "manual"
      });

      return res.status(201).json({
        success: true,
        message: "AI analysis completed and saved.",
        analysis
      });

    } catch (error) {
      console.error("AI analysis error:", error.message);

      return res.status(500).json({
        message: "Unable to complete AI analysis."
      });
    }
  }
);

const investigations = require('./alertWorkflow');
investigations.register(router, canViewAI, canAnalyze);

// GET /api/ai/alerts
// Retrieve alert-worthy analyses for the logged-in user's factory.
router.get(
  "/alerts",
  protect,
  authorize(...canViewAI),
  async (req, res) => {
    try {
      const pagination = parsePagination(req.query);

      if (!pagination) {
        return res.status(400).json({
          message: "Page and limit must be positive whole numbers."
        });
      }

      const filter = investigations.eligible(req.user.factoryId);

      const [alerts, total, summary] = await Promise.all([
        AIAnalysis.find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .skip((pagination.page - 1) * pagination.limit)
          .limit(pagination.limit)
          .populate("analyzedBy", "name email role")
          .populate("readingId").lean(),

        AIAnalysis.countDocuments(filter),
        investigations.summary(req.user.factoryId)
      ]);

      return res.json({
        success: true,
        total,
        page: pagination.page,
        limit: pagination.limit,
        ...summary,
        alerts: await investigations.attach(alerts, req.user.factoryId)
      });

    } catch (error) {
      console.error("Get AI alerts error:", error.message);

      return res.status(500).json({
        message: "Unable to retrieve AI alerts."
      });
    }
  }
);

// GET /api/ai/history
// Retrieve all AI analyses for the logged-in user's factory.
router.get(
  "/history",
  protect,
  authorize(...canViewAI),
  async (req, res) => {
    try {
      const pagination = parsePagination(req.query);

      if (!pagination) {
        return res.status(400).json({
          message: "Page and limit must be positive whole numbers."
        });
      }

      const filter = {
        factoryId: req.user.factoryId
      };

      const [analyses, total] = await Promise.all([
        AIAnalysis.find(filter)
          .sort({ createdAt: -1 })
          .skip((pagination.page - 1) * pagination.limit)
          .limit(pagination.limit)
          .populate("analyzedBy", "name email role")
          .populate("readingId"),

        AIAnalysis.countDocuments(filter)
      ]);

      return res.json({
        success: true,
        total,
        page: pagination.page,
        limit: pagination.limit,
        analyses
      });

    } catch (error) {
      console.error("Get AI history error:", error.message);

      return res.status(500).json({
        message: "Unable to retrieve AI analysis history."
      });
    }
  }
);

module.exports = router;

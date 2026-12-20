const express = require("express");
const WaterReading = require("../models/WaterReading");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();
const stages = WaterReading.schema.path('stage').enumValues;

const canCreateReading = ["ETP Operator", "ETP Supervisor", "System Administrator"];
const canViewReadings = [
  "ETP Operator",
  "ETP Supervisor",
  "Factory Manager",
  "System Administrator"
];

const isFiniteNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

const parseNumber = (value) => {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
};

// Save a new water-quality reading for the logged-in user's factory.
router.post("/", protect, authorize(...canCreateReading), async (req, res) => {
  try {
    const { ph, temperature, turbidity, recordedAt, source, stage = 'unspecified' } = req.body;
    if (!stages.includes(stage)) return res.status(400).json({ message: 'Invalid monitoring stage.' });

    if (ph === undefined || temperature === undefined || turbidity === undefined) {
      return res.status(400).json({
        message: "ph, temperature and turbidity are required."
      });
    }

    const phValue = parseNumber(ph);
    const temperatureValue = parseNumber(temperature);
    const turbidityValue = parseNumber(turbidity);

    if (!isFiniteNumber(phValue) || !isFiniteNumber(temperatureValue) || !isFiniteNumber(turbidityValue)) {
      return res.status(400).json({
        message: "ph, temperature and turbidity must be valid numbers."
      });
    }

    if (phValue < 0 || phValue > 14) {
      return res.status(400).json({
        message: "pH must be between 0 and 14."
      });
    }

    if (temperatureValue < -10 || temperatureValue > 100) {
      return res.status(400).json({
        message: "Temperature must be between -10 and 100 degrees Celsius."
      });
    }

    if (turbidityValue < 0) {
      return res.status(400).json({
        message: "Turbidity cannot be negative."
      });
    }

    let recordedAtValue = new Date();
    if (recordedAt !== undefined && recordedAt !== null && recordedAt !== "") {
      const parsedDate = new Date(recordedAt);
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({
          message: "recordedAt must be a valid date."
        });
      }
      recordedAtValue = parsedDate;
    }

    const allowedSources = ["manual", "simulated", "sensor"];
    let sourceValue = "manual";
    if (source !== undefined && source !== null && source !== "") {
      if (typeof source !== "string" || !allowedSources.includes(source)) {
        return res.status(400).json({
          message: "source must be one of: manual, simulated, sensor."
        });
      }
      sourceValue = source;
    }

    const reading = await WaterReading.create({
      factoryId: req.user.factoryId,
      recordedBy: req.user._id,
      ph: phValue,
      temperature: temperatureValue,
      turbidity: turbidityValue,
      recordedAt: recordedAtValue,
      stage,
      source: sourceValue
    });

    return res.status(201).json({
      message: "Water reading saved successfully.",
      reading
    });
  } catch (error) {
    console.error("Create water reading error:", error.message);
    return res.status(500).json({
      message: "Unable to save water reading."
    });
  }
});

router.get('/latest-by-stage', protect, authorize(...canViewReadings), async (req, res) => {
  const entries = await Promise.all(stages.map(async stage => {
    // Equality to null includes legacy documents with no stage.
    const filter = { factoryId: req.user.factoryId,
      stage: stage === 'unspecified' ? { $in: [null, 'unspecified'] } : stage };
    const reading = await WaterReading.findOne(filter)
      .sort({ recordedAt: -1, createdAt: -1, _id: -1 }).lean();
    return [stage, reading ? { ...reading, stage } : null];
  }));
  res.json({ stages: Object.fromEntries(entries) });
});

// Get water-quality readings for the logged-in user's factory (newest first).
router.get("/", protect, authorize(...canViewReadings), async (req, res) => {
  try {
    const { from, to, limit } = req.query;
    const filter = { factoryId: req.user.factoryId };

    if (from !== undefined || to !== undefined) {
      filter.recordedAt = {};

      if (from !== undefined && from !== "") {
        const fromDate = new Date(from);
        if (Number.isNaN(fromDate.getTime())) {
          return res.status(400).json({
            message: "from must be a valid date."
          });
        }
        filter.recordedAt.$gte = fromDate;
      }

      if (to !== undefined && to !== "") {
        const toDate = new Date(to);
        if (Number.isNaN(toDate.getTime())) {
          return res.status(400).json({
            message: "to must be a valid date."
          });
        }
        // If the client sends a date-only value (YYYY-MM-DD), include the full day.
        if (typeof to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
          toDate.setHours(23, 59, 59, 999);
        }
        filter.recordedAt.$lte = toDate;
      }

      if (
        filter.recordedAt.$gte &&
        filter.recordedAt.$lte &&
        filter.recordedAt.$gte > filter.recordedAt.$lte
      ) {
        return res.status(400).json({
          message: "from date cannot be after to date."
        });
      }
    }

    const DEFAULT_LIMIT = 100;
    const MAX_LIMIT = 500;
    let limitValue = DEFAULT_LIMIT;

    if (limit !== undefined && limit !== "") {
      const parsedLimit = Number(limit);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
        return res.status(400).json({
          message: "limit must be a positive whole number."
        });
      }
      limitValue = Math.min(parsedLimit, MAX_LIMIT);
    }

    const readings = await WaterReading.find(filter)
      .sort({ recordedAt: -1, createdAt: -1, _id: -1 })
      .limit(limitValue)
      .populate("recordedBy", "name email role");

    return res.json({
      count: readings.length,
      readings
    });
  } catch (error) {
    console.error("Get water readings error:", error.message);
    return res.status(500).json({
      message: "Unable to retrieve water readings."
    });
  }
});

module.exports = router;


const mongoose = require("mongoose");

const aiAnalysisSchema = new mongoose.Schema(
  {
    factoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Factory",
      required: true,
      index: true
    },

    readingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WaterReading",
      default: null
    },

    analyzedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    ph: {
      type: Number,
      required: true
    },

    temperature: {
      type: Number,
      required: true
    },

    turbidity: {
      type: Number,
      required: true
    },

    isAnomaly: {
      type: Boolean,
      required: true
    },

    anomalyScore: {
      type: Number,
      required: true
    },

    severity: {
      type: String,
      enum: ["Normal", "Warning", "Critical"],
      required: true
    },

    parameters: {
      type: [String],
      default: []
    },

    explanation: {
      type: String,
      required: true
    },

    source: {
      type: String,
      enum: ["manual", "simulated", "sensor"],
      default: "manual"
    }
  },
  { timestamps: true }
);

aiAnalysisSchema.index({ factoryId: 1, createdAt: -1 });
aiAnalysisSchema.index({ factoryId: 1, isAnomaly: 1, createdAt: -1 });

module.exports = mongoose.model("AIAnalysis", aiAnalysisSchema);

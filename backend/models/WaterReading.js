const mongoose = require("mongoose");

const waterReadingSchema = new mongoose.Schema(
  {
    factoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Factory",
      required: true,
      index: true
    },

    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    ph: {
      type: Number,
      required: true,
      min: 0,
      max: 14
    },

    temperature: {
      type: Number,
      required: true,
      min: -10,
      max: 100
    },

    turbidity: {
      type: Number,
      required: true,
      min: 0
    },

    recordedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true
    },

    source: {
      type: String,
      enum: ["manual", "simulated", "sensor"],
      default: "manual"
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("WaterReading", waterReadingSchema);

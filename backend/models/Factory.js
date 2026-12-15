
const mongoose = require("mongoose");

const factorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    industry: {
      type: String,
      default: "Textile"
    },
    location: {
      type: String,
      default: "Bangladesh"
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Factory", factorySchema);

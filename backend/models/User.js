
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    password: {
      type: String,
      required: true,
      select: false
    },

    role: {
      type: String,
      required: true,
      enum: [
        "ETP Operator",
        "ETP Supervisor",
        "Factory Manager",
        "System Administrator"
      ]
    },

    factoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Factory",
      required: true
    },

    sessionVersion: { type: Number, default: 0 },
    resetDigest: { type: String, select: false },
    resetExpires: { type: Date, select: false },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);

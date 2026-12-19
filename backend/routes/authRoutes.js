
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Factory = require("../models/Factory");
const User = require("../models/User");
const { protect } = require("../middleware/auth");

const router = express.Router();

// Employee login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required."
      });
    }

    const user = await User.findOne({
      email: email.toLowerCase().trim()
    }).select("+password");

//     console.log("Login diagnostic:", {
//   userFound: Boolean(user),
//   isActive: user?.isActive,
//   passwordFieldPresent: Boolean(user?.password)
// });

    if (!user || !user.isActive) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    //console.log("Password matched:", isMatch);

    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid email or password."
      });
    }

    const factory = await Factory.findOne({ _id: user.factoryId, isActive: { $ne: false } });
    if (!factory) return res.status(401).json({ message: "Factory unavailable." });
    const token = jwt.sign(
      { id: user._id, version: user.sessionVersion },
      process.env.JWT_SECRET,
      { expiresIn: "1d", jwtid: require("node:crypto").randomUUID() }
    );

    res.json({
      message: "Login successful.",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        factoryId: user.factoryId,
        factoryName: factory.name
      }
    });
  } catch (error) {
    console.error("Login error:", error.message);
    res.status(500).json({
      message: "Server error during login."
    });
  }
});

// Get currently logged-in employee
router.get("/me", protect, (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      factoryId: req.user.factoryId,
      factoryName: req.factory.name
    }
  });
});

router.use(require('./passwordReset'));
module.exports = router;

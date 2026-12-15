
require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Factory = require("../models/Factory");

const createAdmin = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected.");

    const name = process.env.ADMIN_NAME;
    const email = process.env.ADMIN_EMAIL?.toLowerCase().trim();
    const password = process.env.ADMIN_PASSWORD;

    if (!name || !email || !password) {
      throw new Error("Missing admin details in .env");
    }

    if (password.length < 12) {
      throw new Error("Admin password must be at least 12 characters.");
    }

    // Create or find the demo factory
    let factory = await Factory.findOne({
      name: "GreenTex Textile Factory"
    });

    if (!factory) {
      factory = await Factory.create({
        name: "GreenTex Textile Factory",
        industry: "Textile",
        location: "Bangladesh"
      });

      console.log("Demo factory created.");
    }

    // Prevent duplicate administrator accounts
    const existingAdmin = await User.findOne({
      role: "System Administrator",
      factoryId: factory._id
    });

    if (existingAdmin) {
      console.log("Administrator already exists.");
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const admin = await User.create({
      name,
      email,
      password: hashedPassword,
      role: "System Administrator",
      factoryId: factory._id
    });

    console.log("Administrator created successfully!");
    console.log("Admin email:", admin.email);
    console.log("Factory:", factory.name);

  } catch (error) {
    console.error("Setup failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

createAdmin();

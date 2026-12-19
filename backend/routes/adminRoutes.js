
const express = require("express");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { protect, authorize } = require("../middleware/auth");

const router = express.Router();

// Only these roles can be assigned by the administrator.
const employeeRoles = [
  "ETP Operator",
  "ETP Supervisor",
  "Factory Manager"
];

// All routes require an authenticated System Administrator.
router.use(protect, authorize("System Administrator"));

// 1. Create an employee
router.post("/users", async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({
        message: "Name, email, password and role are required."
      });
    }

    if (!employeeRoles.includes(role)) {
      return res.status(400).json({
        message: "Invalid employee role."
      });
    }

    if (password.length < 12) {
      return res.status(400).json({
        message: "Password must be at least 12 characters."
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: "An account with this email already exists."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const employee = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role,
      factoryId: req.user.factoryId
    });

    res.status(201).json({
      message: "Employee created successfully.",
      employee: {
        id: employee._id,
        name: employee.name,
        email: employee.email,
        role: employee.role,
        isActive: employee.isActive
      }
    });
  } catch (error) {
    console.error("Create employee error:", error.message);
    res.status(500).json({
      message: "Unable to create employee."
    });
  }
});

// 2. Get employees belonging to this factory
router.get("/users", async (req, res) => {
  try {
    const employees = await User.find({
      factoryId: req.user.factoryId
    }).select("name email role isActive createdAt");

    res.json({ employees });
  } catch (error) {
    console.error("Get employees error:", error.message);
    res.status(500).json({
      message: "Unable to retrieve employees."
    });
  }
});

// 3. Activate or deactivate an employee
router.patch("/users/:id/status", async (req, res) => {
  try {
    const { isActive } = req.body;

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        message: "isActive must be true or false."
      });
    }

    const employee = await User.findOne({
      _id: req.params.id,
      factoryId: req.user.factoryId,
      role: { $in: employeeRoles }
    });

    if (!employee) {
      return res.status(404).json({
        message: "Employee not found."
      });
    }

    employee.isActive = isActive;
    await employee.save();

    res.json({
      message: "Employee status updated.",
      employee: {
        id: employee._id,
        name: employee.name,
        role: employee.role,
        isActive: employee.isActive
      }
    });
  } catch (error) {
    console.error("Update employee error:", error.message);
    res.status(500).json({
      message: "Unable to update employee."
    });
  }
});
// 4. Edit or update an employee
router.patch("/users/:id", async (req, res) => {
  try {
    const { name, email, role, password } = req.body;

    if (!name || !email || !role) {
      return res.status(400).json({
        message: "Name, email and role are required."
      });
    }

    if (!employeeRoles.includes(role)) {
      return res.status(400).json({
        message: "Invalid employee role."
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingEmail = await User.findOne({
      email: normalizedEmail,
      _id: { $ne: req.params.id }
    });

    if (existingEmail) {
      return res.status(409).json({
        message: "This email is already being used."
      });
    }

    const employee = await User.findOne({
      _id: req.params.id,
      factoryId: req.user.factoryId,
      role: { $in: employeeRoles }
    });

    if (!employee) {
      return res.status(404).json({
        message: "Employee not found."
      });
    }

    employee.name = name.trim();
    if (employee.email !== normalizedEmail || password) {
      employee.resetDigest = undefined;
      employee.resetExpires = undefined;
      employee.$inc('sessionVersion', 1);
    }
    employee.email = normalizedEmail;
    employee.role = role;

    if (password) {
      if (password.length < 12) {
        return res.status(400).json({
          message: "Password must be at least 12 characters."
        });
      }

      employee.password = await bcrypt.hash(password, 12);
    }

    await employee.save();

    res.json({
      message: "Employee updated successfully."
    });
  } catch (error) {
    console.error("Update employee error:", error.message);
    res.status(500).json({
      message: "Unable to update employee."
    });
  }
});

// 5. Delete an employee
router.delete("/users/:id", async (req, res) => {
  try {
    const employee = await User.findOneAndDelete({
      _id: req.params.id,
      factoryId: req.user.factoryId,
      role: { $in: employeeRoles }
    });

    if (!employee) {
      return res.status(404).json({
        message: "Employee not found."
      });
    }

    res.json({
      message: "Employee deleted successfully."
    });
  } catch (error) {
    console.error("Delete employee error:", error.message);
    res.status(500).json({
      message: "Unable to delete employee."
    });
  }
});

const Factory = require('../models/Factory');
const industries = ['Textile', 'Garment', 'Dyeing and Finishing', 'Other'];
const text = value => typeof value === 'string' && value.trim() && value.length <= 150;

router.get('/factories', async (req, res) => {
  const factories = await Factory.find({ $or: [
    { _id: req.user.factoryId }, { createdBy: req.user._id }
  ] }).select('name industry location isActive');
  res.json({ factories });
});

// Provision a separate account. Creation never changes the caller's factory.
router.post('/factories', async (req, res) => {
  const { name, industry, location, adminName, email, password } = req.body || {};
  if (![name, location, adminName, email].every(text) || !industries.includes(industry)
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || typeof password !== 'string' || password.trim().length < 12 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ message: 'Invalid factory or administrator details.' });
  }
  try {
    const hash = await bcrypt.hash(password, 12);
    const factory = await Factory.db.transaction(async session => {
      const [record] = await Factory.create([{ name, industry, location, createdBy: req.user._id }], { session });
      await User.create([{ name: adminName, email, password: hash,
        role: 'System Administrator', factoryId: record._id }], { session });
      return record;
    });
    res.status(201).json({ factory });
  } catch (error) {
    res.status(error.code === 11000 ? 409 : 500).json({ message: 'Unable to provision this factory and account.' });
  }
});

router.patch('/factories/:id', async (req, res) => {
  const { name, industry, location, isActive } = req.body || {};
  const own = String(req.user.factoryId) === req.params.id;
  if (!/^[a-f0-9]{24}$/.test(req.params.id) || !text(name) || !text(location) ||
      !industries.includes(industry) || typeof isActive !== 'boolean' || (own && !isActive)) {
    return res.status(400).json({ message: 'Invalid factory settings.' });
  }
  try {
    const filter = { _id: req.params.id };
    if (!own) filter.createdBy = req.user._id;
    const factory = await Factory.findOneAndUpdate(filter, { name, industry, location, isActive },
      { new: true, runValidators: true });
    if (!factory) return res.sendStatus(404);
    res.json({ factory });
  } catch { res.status(409).json({ message: 'Cannot update this factory.' }); }
});

module.exports = router;

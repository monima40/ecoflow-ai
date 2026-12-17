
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

module.exports = router;

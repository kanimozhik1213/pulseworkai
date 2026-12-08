const bcrypt = require("bcryptjs");
const Employee = require("../models/Employee");
const File = require("../models/File");
const cloudinary = require("../config/cloudinaryConfig");
const generateToken = require("../utils/generateToken");
const logger = require("../config/logger");

const { byEmployeeId, cleanEmployee } = require("../utils/employeeHelpers");

// Check whether the password is already bcrypt hashed
const isHashed = (value) => /^\$2[aby]\$/.test(value || "");

// Convert skills into an array
const toSkills = (skills) =>
  Array.isArray(skills)
    ? skills.map((s) => String(s).trim()).filter(Boolean)
    : String(skills || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

// Cookie configuration
const cookieOptions = {
  httpOnly: true,
  secure: false, // localhost development
  sameSite: "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: "/",
};

// POST /api/employees/login
exports.loginEmployee = async (req, res, next) => {
  try {
    const employeeId = String(req.body.employeeId || "").trim();
    const password = String(req.body.password || "");

    if (!employeeId || !password) {
      return res
        .status(400)
        .json({ message: "Enter your Employee ID and password." });
    }

    const employee = await Employee.findOne(byEmployeeId(employeeId));

    if (!employee) {
      logger.warn("Login failed", {
        type: "audit",
        action: "login_failed",
        employeeId,
        reason: "unknown_id",
        ip: req.ip,
      });

      return res
        .status(401)
        .json({ message: "Invalid Employee ID or password." });
    }

    let valid = false;

    if (isHashed(employee.password)) {
      valid = await bcrypt.compare(password, employee.password);
    } else {
      // Support old plain-text passwords and upgrade them
      valid = employee.password === password;

      if (valid) {
        employee.password = await bcrypt.hash(password, 10);
        await employee.save();
      }
    }

    if (!valid) {
      logger.warn("Login failed", {
        type: "audit",
        action: "login_failed",
        employeeId,
        reason: "wrong_password",
        ip: req.ip,
      });

      return res
        .status(401)
        .json({ message: "Invalid Employee ID or password." });
    }

    const token = generateToken(employee);

    res.clearCookie("managerToken", { ...cookieOptions, maxAge: undefined });
    res.clearCookie("employeeToken", { ...cookieOptions, maxAge: undefined });

    const cookieName =
      employee.accountRole === "manager" ? "managerToken" : "employeeToken";

    res.cookie(cookieName, token, cookieOptions);

    logger.info("Login success", {
      type: "audit",
      action: "login",
      employeeId: employee.employeeId,
      role: employee.accountRole,
      ip: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      employee: cleanEmployee(employee),
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/employees/logout
exports.logoutEmployee = async (req, res, next) => {
  try {
    res.clearCookie("managerToken", { ...cookieOptions, maxAge: undefined });
    res.clearCookie("employeeToken", { ...cookieOptions, maxAge: undefined });

    logger.info("Logout", {
      type: "audit",
      action: "logout",
      employeeId: req.user?.employeeId,
    });

    return res
      .status(200)
      .json({ success: true, message: "Logged out successfully." });
  } catch (error) {
    next(error);
  }
};

// GET /api/employees/me
exports.getCurrentEmployee = async (req, res, next) => {
  try {
    return res.status(200).json({ employee: cleanEmployee(req.user) });
  } catch (error) {
    next(error);
  }
};

// GET /api/employees
exports.getEmployees = async (req, res, next) => {
  try {
    const employees = await Employee.find().sort({ createdAt: 1 });

    return res.json({ employees: employees.map(cleanEmployee) });
  } catch (error) {
    next(error);
  }
};

// GET /api/employees/:id
exports.getEmployeeById = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    return res.json({ employee: cleanEmployee(employee) });
  } catch (error) {
    next(error);
  }
};

// POST /api/employees
exports.createEmployee = async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const employeeId = String(req.body.employeeId || "").trim();
    const role = String(req.body.role || "").trim();
    const password = String(req.body.password || "");

    if (!name || !employeeId || !role || !password) {
      return res.status(400).json({ message: "Fill in all required fields." });
    }

    if (password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must contain at least 6 characters." });
    }

    if (await Employee.exists(byEmployeeId(employeeId))) {
      return res
        .status(409)
        .json({ message: "This Employee ID already exists." });
    }

    const employee = await Employee.create({
      name,
      employeeId,
      role,
      accountRole: "employee",
      skills: toSkills(req.body.skills),
      password: await bcrypt.hash(password, 10),
    });

    logger.info("Employee created", {
      type: "audit",
      action: "employee_create",
      newEmployeeId: employee.employeeId,
      by: req.user?.employeeId,
    });

    return res.status(201).json({
      message: "Employee created successfully.",
      employee: cleanEmployee(employee),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ message: "This Employee ID already exists." });
    }

    next(error);
  }
};

// PUT /api/employees/:id
exports.updateEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    const { name, employeeId, role, skills, password } = req.body;

    if (name !== undefined) {
      const value = String(name).trim();

      if (!value) {
        return res.status(400).json({ message: "Name cannot be empty." });
      }

      employee.name = value;
    }

    if (employeeId !== undefined) {
      const value = String(employeeId).trim();

      if (!value) {
        return res
          .status(400)
          .json({ message: "Employee ID cannot be empty." });
      }

      const taken = await Employee.exists({
        ...byEmployeeId(value),
        _id: { $ne: employee._id },
      });

      if (taken) {
        return res
          .status(409)
          .json({ message: "This Employee ID already exists." });
      }

      employee.employeeId = value;
    }

    if (role !== undefined) {
      const value = String(role).trim();

      if (!value) {
        return res.status(400).json({ message: "Role cannot be empty." });
      }

      employee.role = value;
    }

    if (skills !== undefined) {
      employee.skills = toSkills(skills);
    }

    let passwordChanged = false;

    if (password !== undefined) {
      const newPassword = String(password);

      if (newPassword.length < 6) {
        return res
          .status(400)
          .json({ message: "Password must contain at least 6 characters." });
      }

      employee.password = await bcrypt.hash(newPassword, 10);
      passwordChanged = true;
    }

    await employee.save();

    if (passwordChanged) {
      logger.info("Employee password changed", {
        type: "audit",
        action: "password_change",
        targetId: String(employee._id),
        by: req.user?.employeeId,
      });
    }

    return res.json({
      message: "Employee updated successfully.",
      employee: cleanEmployee(employee),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ message: "This Employee ID already exists." });
    }

    next(error);
  }
};

// DELETE /api/employees/:id (also removes Cloudinary files)
exports.deleteEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    const files = await File.find({ employee: employee._id });

    const jobs = files.map((file) =>
      cloudinary.uploader.destroy(file.publicId, {
        resource_type: file.resourceType || "image",
      })
    );

    if (employee.profileImage?.publicId) {
      jobs.push(
        cloudinary.uploader.destroy(employee.profileImage.publicId, {
          resource_type: "image",
        })
      );
    }

    await Promise.allSettled(jobs);

    await File.deleteMany({ employee: employee._id });

    await employee.deleteOne();

    logger.info("Employee deleted", {
      type: "audit",
      action: "employee_delete",
      targetId: String(employee._id),
      by: req.user?.employeeId,
    });

    return res.json({ message: "Employee deleted successfully." });
  } catch (error) {
    next(error);
  }
};

const bcrypt = require("bcryptjs");
const Employee = require("../models/Employee");
const File = require("../models/file");
const cloudinary = require("../config/cloudinaryConfig");
const generateToken = require("../utils/generateToken");
const logger = require("../config/logger");
const { notifyAllManagers } = require("../utils/sendNotification");
const { validatePassword } = require("../utils/passwordPolicy");

const { byEmployeeId, cleanEmployee } = require("../utils/employeeHelpers");

// Account lock: 4 wrong passwords -> locked for 2 minutes
const MAX_FAILED_ATTEMPTS = 4;
const LOCK_MINUTES = 2;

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

// Cookie configuration for Vercel frontend + Render backend
const cookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "none",
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: "/",
};

// Never send lock counters to the browser
const safeEmployee = (employee) => {
  const clean = cleanEmployee(employee);

  if (!clean) return null;

  delete clean.failedLoginAttempts;
  delete clean.lockUntil;

  return clean;
};

const formatWait = (seconds) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;

  return m > 0 ? `${m} min ${s} sec` : `${s} sec`;
};

// POST /api/employees/login
exports.loginEmployee = async (req, res, next) => {
  try {
    const employeeId = String(req.body.employeeId || "").trim();
    const password = String(req.body.password || "");

    if (!employeeId || !password) {
      return res.status(400).json({
        message: "Enter your Employee ID and password.",
      });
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

      return res.status(401).json({
        message: "Invalid Employee ID or password.",
      });
    }

    if (employee.lockUntil && employee.lockUntil > new Date()) {
      const seconds = Math.ceil(
        (employee.lockUntil - Date.now()) / 1000
      );

      logger.warn("Login blocked", {
        type: "audit",
        action: "login_blocked",
        employeeId: employee.employeeId,
        reason: "account_locked",
        ip: req.ip,
      });

      return res.status(429).json({
        message: `Too many wrong attempts. Try again in ${formatWait(seconds)}.`,
        retryAfterSeconds: seconds,
      });
    }

    let valid = false;

    if (isHashed(employee.password)) {
      valid = await bcrypt.compare(password, employee.password);
    } else {
      valid = employee.password === password;

      if (valid) {
        employee.password = await bcrypt.hash(password, 10);
        await employee.save();
      }
    }

    if (!valid) {
      employee.failedLoginAttempts =
        (employee.failedLoginAttempts || 0) + 1;

      if (employee.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        employee.lockUntil = new Date(
          Date.now() + LOCK_MINUTES * 60 * 1000
        );

        employee.failedLoginAttempts = 0;
        await employee.save();

        logger.warn("Account locked", {
          type: "audit",
          action: "account_locked",
          employeeId: employee.employeeId,
          minutes: LOCK_MINUTES,
          ip: req.ip,
        });

        return res.status(429).json({
          message: `Too many wrong attempts. Account locked for ${LOCK_MINUTES} minutes.`,
          retryAfterSeconds: LOCK_MINUTES * 60,
        });
      }

      await employee.save();

      logger.warn("Login failed", {
        type: "audit",
        action: "login_failed",
        employeeId,
        reason: "wrong_password",
        attempts: employee.failedLoginAttempts,
        ip: req.ip,
      });

      const left =
        MAX_FAILED_ATTEMPTS - employee.failedLoginAttempts;

      return res.status(401).json({
        message: `Invalid Employee ID or password. ${left} attempt(s) left.`,
      });
    }

    // Clear failed login counters
    if (employee.failedLoginAttempts || employee.lockUntil) {
      employee.failedLoginAttempts = 0;
      employee.lockUntil = null;
      await employee.save();
    }

    // Employee must wait for manager approval
    if (employee.approvalStatus === "pending") {
      return res.status(403).json({
        message: "Your registration is waiting for manager approval.",
      });
    }

    if (employee.approvalStatus === "rejected") {
      return res.status(403).json({
        message: "Your registration was not approved.",
      });
    }

    // Employee ID and role must be assigned before login
    if (
      employee.accountRole === "employee" &&
      (!employee.employeeId || !employee.role)
    ) {
      return res.status(403).json({
        message:
          "Your manager has not assigned your Employee ID and role yet.",
      });
    }

    const token = generateToken(employee);

    res.clearCookie("managerToken", {
      ...cookieOptions,
      maxAge: undefined,
    });

    res.clearCookie("employeeToken", {
      ...cookieOptions,
      maxAge: undefined,
    });

    const cookieName =
      employee.accountRole === "manager"
        ? "managerToken"
        : "employeeToken";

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
      token,
      employee: safeEmployee(employee),
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/employees/register
// Employee registers with name, email and password.
// Manager assigns Employee ID and role later.
exports.registerEmployee = async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "Fill in your name, email and password.",
      });
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email)) {
      return res.status(400).json({
        message: "Enter a valid email address.",
      });
    }

    const passwordError = validatePassword(password);

    if (passwordError) {
      return res.status(400).json({
        message: passwordError,
      });
    }

    if (await Employee.exists({ email })) {
      return res.status(409).json({
        message: "This email is already registered.",
      });
    }

    const employee = await Employee.create({
      name,
      email,
      role: "",
      accountRole: "employee",
      approvalStatus: "pending",
      skills: [],
      password: await bcrypt.hash(password, 10),
    });

    logger.info("Employee registration submitted", {
      type: "audit",
      action: "employee_register",
      email,
      ip: req.ip,
    });

    // Notify all managers about the new registration
    try {
      const managers = await Employee.find({
        accountRole: "manager",
      })
        .select("name employeeId accountRole")
        .lean();

      const io = req.app.get("io");

      await notifyAllManagers(io, managers, {
        title: "New employee registration",
        message: `${name} (${email}) is waiting for Employee ID and role assignment.`,
        type: "employee_registered",
      });
    } catch (notificationError) {
      logger.error("Registration notification error", {
        message: notificationError.message,
      });
    }

    return res.status(201).json({
      success: true,
      message:
        "Registration submitted successfully. Please wait for the manager to assign your Employee ID and approve your account.",
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This email is already registered.",
      });
    }

    next(error);
  }
};

// POST /api/employees/logout
exports.logoutEmployee = async (req, res, next) => {
  try {
    res.clearCookie("managerToken", {
      ...cookieOptions,
      maxAge: undefined,
    });

    res.clearCookie("employeeToken", {
      ...cookieOptions,
      maxAge: undefined,
    });

    logger.info("Logout", {
      type: "audit",
      action: "logout",
      employeeId: req.user?.employeeId,
    });

    return res.status(200).json({
      success: true,
      message: "Logged out successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/employees/me
exports.getCurrentEmployee = async (req, res, next) => {
  try {
    return res.status(200).json({
      employee: safeEmployee(req.user),
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/employees
exports.getEmployees = async (req, res, next) => {
  try {
    const employees = await Employee.find({
      approvalStatus: { $nin: ["pending", "rejected"] },
    }).sort({ createdAt: 1 });

    return res.json({
      employees: employees.map(safeEmployee),
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/employees/pending
exports.getPendingEmployees = async (req, res, next) => {
  try {
    const employees = await Employee.find({
      approvalStatus: "pending",
    }).sort({ createdAt: 1 });

    return res.json({
      employees: employees.map(safeEmployee),
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/employees/:id/approve
// Manager must assign Employee ID and role before approval.
exports.approveEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        message: "Employee not found.",
      });
    }

    if (employee.approvalStatus !== "pending") {
      return res.status(409).json({
        message: "This registration is not waiting for approval.",
      });
    }

    // Accept assignment details from the manager's approval request.
    const employeeId = String(
      req.body.employeeId || employee.employeeId || ""
    ).trim();

    const role = String(
      req.body.role || employee.role || ""
    ).trim();

    if (!employeeId || !role) {
      return res.status(400).json({
        message: "Assign an Employee ID and role before approving.",
      });
    }

    if (!/^[A-Za-z0-9_-]{3,20}$/.test(employeeId)) {
      return res.status(400).json({
        message:
          "Employee ID must be 3 to 20 letters, numbers, - or _ (no spaces).",
      });
    }

    if (employeeId.toLowerCase().startsWith("manager")) {
      return res.status(400).json({
        message: "This Employee ID is not available.",
      });
    }

    const existingEmployee = await Employee.exists({
      ...byEmployeeId(employeeId),
      _id: { $ne: employee._id },
    });

    if (existingEmployee) {
      return res.status(409).json({
        message: "This Employee ID already exists.",
      });
    }

    employee.employeeId = employeeId;
    employee.role = role;
    employee.approvalStatus = "approved";

    await employee.save();

    logger.info("Employee approved", {
      type: "audit",
      action: "employee_approve",
      targetId: String(employee._id),
      employeeId: employee.employeeId,
      by: req.user?.employeeId,
    });

    return res.json({
      message: `${employee.name} was approved successfully.`,
      employee: safeEmployee(employee),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This Employee ID already exists.",
      });
    }

    next(error);
  }
};

// PATCH /api/employees/:id/reject
exports.rejectEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        message: "Employee not found.",
      });
    }

    if (employee.approvalStatus !== "pending") {
      return res.status(409).json({
        message: "This registration is not waiting for approval.",
      });
    }

    await employee.deleteOne();

    logger.info("Employee registration rejected", {
      type: "audit",
      action: "employee_reject",
      employeeId: employee.employeeId,
      by: req.user?.employeeId,
    });

    return res.json({
      message: `${employee.name}'s request was rejected.`,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/employees/:id
exports.getEmployeeById = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        message: "Employee not found.",
      });
    }

    return res.json({
      employee: safeEmployee(employee),
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/employees
// Manager creates an already-approved employee account
exports.createEmployee = async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const employeeId = String(req.body.employeeId || "").trim();
    const role = String(req.body.role || "").trim();
    const password = String(req.body.password || "");

    if (!name || !employeeId || !role || !password) {
      return res.status(400).json({
        message: "Fill in all required fields.",
      });
    }

    if (!/^[A-Za-z0-9_-]{3,20}$/.test(employeeId)) {
      return res.status(400).json({
        message:
          "Employee ID must be 3 to 20 letters, numbers, - or _ (no spaces).",
      });
    }

    if (employeeId.toLowerCase().startsWith("manager")) {
      return res.status(400).json({
        message: "This Employee ID is not available.",
      });
    }

    const passwordError = validatePassword(password);

    if (passwordError) {
      return res.status(400).json({
        message: passwordError,
      });
    }

    if (await Employee.exists(byEmployeeId(employeeId))) {
      return res.status(409).json({
        message: "This Employee ID already exists.",
      });
    }

    const employee = await Employee.create({
      name,
      employeeId,
      role,
      accountRole: "employee",
      approvalStatus: "approved",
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
      employee: safeEmployee(employee),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This Employee ID already exists.",
      });
    }

    next(error);
  }
};

// PUT /api/employees/:id
exports.updateEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        message: "Employee not found.",
      });
    }

    const { name, employeeId, role, skills, password } = req.body;

    if (name !== undefined) {
      const value = String(name).trim();

      if (!value) {
        return res.status(400).json({
          message: "Name cannot be empty.",
        });
      }

      employee.name = value;
    }

    if (employeeId !== undefined) {
      const value = String(employeeId).trim();

      if (!value || !/^[A-Za-z0-9_-]{3,20}$/.test(value)) {
        return res.status(400).json({
          message: "Enter a valid Employee ID.",
        });
      }

      if (value.toLowerCase().startsWith("manager")) {
        return res.status(400).json({
          message: "This Employee ID is not available.",
        });
      }

      const taken = await Employee.exists({
        ...byEmployeeId(value),
        _id: { $ne: employee._id },
      });

      if (taken) {
        return res.status(409).json({
          message: "This Employee ID already exists.",
        });
      }

      employee.employeeId = value;
    }

    if (role !== undefined) {
      const value = String(role).trim();

      if (!value) {
        return res.status(400).json({
          message: "Role cannot be empty.",
        });
      }

      employee.role = value;
    }

    if (skills !== undefined) {
      employee.skills = toSkills(skills);
    }

    let passwordChanged = false;

    if (password !== undefined) {
      const newPassword = String(password);
      const passwordError = validatePassword(newPassword);

      if (passwordError) {
        return res.status(400).json({
          message: passwordError,
        });
      }

      employee.password = await bcrypt.hash(newPassword, 10);
      employee.failedLoginAttempts = 0;
      employee.lockUntil = null;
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
      employee: safeEmployee(employee),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This Employee ID already exists.",
      });
    }

    next(error);
  }
};

// DELETE /api/employees/:id
exports.deleteEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        message: "Employee not found.",
      });
    }

    const files = await File.find({
      employee: employee._id,
    });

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

    await File.deleteMany({
      employee: employee._id,
    });

    await employee.deleteOne();

    logger.info("Employee deleted", {
      type: "audit",
      action: "employee_delete",
      targetId: String(employee._id),
      by: req.user?.employeeId,
    });

    return res.json({
      message: "Employee deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

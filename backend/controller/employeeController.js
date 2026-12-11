const bcrypt = require("bcryptjs");
const Employee = require("../models/Employee");
const File = require("../models/file");
const cloudinary = require("../config/cloudinaryConfig");
const generateToken = require("../utils/generateToken");
const logger = require("../config/logger");
const {
  sendNotification,
  notifyAllManagers,
} = require("../utils/sendNotification");
const { validatePassword } = require("../utils/passwordPolicy");

const {
  byEmployeeId,
  cleanEmployee,
} = require("../utils/employeeHelpers");

const RegistrationRequest = require("../models/RegistrationRequest");

const MAX_FAILED_ATTEMPTS = 4;
const LOCK_MINUTES = 2;

const isHashed = (value) => /^\$2[aby]\$/.test(value || "");

const toSkills = (skills) =>
  Array.isArray(skills)
    ? skills.map((s) => String(s).trim()).filter(Boolean)
    : String(skills || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

const getCookieOptions = (req) => {
  const isHttps = Boolean(
    req?.secure ||
      req?.headers?.["x-forwarded-proto"] === "https" ||
      process.env.NODE_ENV === "production"
  );

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  };
};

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

// ======================================
// PASSWORD VALIDATION
// ======================================

const checkPassword = (password, res) => {
  const result = validatePassword(password);

  if (result.valid) return true;

  res.status(400).json({
    success: false,
    message: result.message,
    failed: result.failed,
  });

  return false;
};

// ======================================
// EMPLOYEE LOGIN
// POST /api/employees/login
// ======================================

exports.loginEmployee = async (req, res, next) => {
  try {
    const employeeId = String(req.body.employeeId || "").trim();
    const password = String(req.body.password || "");

    if (!employeeId || !password) {
      return res.status(400).json({
        message: "Enter your Employee ID and password.",
      });
    }

    const employee = await Employee.findOne(
      byEmployeeId(employeeId)
    );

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

        return res.status(429).json({
          message: `Too many wrong attempts. Account locked for ${LOCK_MINUTES} minutes.`,
          retryAfterSeconds: LOCK_MINUTES * 60,
        });
      }

      await employee.save();

      const left =
        MAX_FAILED_ATTEMPTS - employee.failedLoginAttempts;

      return res.status(401).json({
        message: `Invalid Employee ID or password. ${left} attempt(s) left.`,
      });
    }

    if (employee.failedLoginAttempts || employee.lockUntil) {
      employee.failedLoginAttempts = 0;
      employee.lockUntil = null;
      await employee.save();
    }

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

    const cookieOpts = getCookieOptions(req);

    res.clearCookie("managerToken", cookieOpts);
    res.clearCookie("employeeToken", cookieOpts);

    const cookieName =
      employee.accountRole === "manager"
        ? "managerToken"
        : "employeeToken";

    res.cookie(cookieName, token, cookieOpts);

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

// ======================================
// EMPLOYEE REGISTRATION
// POST /api/employees/register
// Supports full employee registration (pending Employee account)
// as well as legacy email-only registration requests.
// ======================================

exports.registerEmployee = async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "")
      .trim()
      .toLowerCase();
    const role = String(req.body.role || "").trim();
    const employeeId = String(req.body.employeeId || "").trim();
    const password = String(req.body.password || "");
    const skills = toSkills(req.body.skills);

    const hasAccountCredentials = Boolean(
      employeeId || password || req.body.skills !== undefined
    );

    if (hasAccountCredentials) {
      if (!name || !employeeId || !role || !password) {
        return res.status(400).json({
          success: false,
          message:
            "Enter your full name, Employee ID, role, and password.",
        });
      }

      if (!/^[A-Za-z0-9_-]{3,20}$/.test(employeeId)) {
        return res.status(400).json({
          success: false,
          message:
            "Employee ID must be 3 to 20 letters, numbers, - or _.",
        });
      }

      if (employeeId.toLowerCase().startsWith("manager")) {
        return res.status(400).json({
          success: false,
          message: "This Employee ID is not available.",
        });
      }

      if (email) {
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailPattern.test(email)) {
          return res.status(400).json({
            success: false,
            message: "Enter a valid email address.",
          });
        }
      }

      if (!checkPassword(password, res)) return;

      if (await Employee.exists(byEmployeeId(employeeId))) {
        return res.status(409).json({
          success: false,
          message: "This Employee ID is already registered.",
        });
      }

      if (email && (await Employee.exists({ email }))) {
        return res.status(409).json({
          success: false,
          message: "An employee account already exists with this email.",
        });
      }

      const employeeData = {
        name,
        employeeId,
        role,
        accountRole: "employee",
        approvalStatus: "pending",
        skills,
        password: await bcrypt.hash(password, 10),
      };

      if (email) {
        employeeData.email = email;
      }

      const pendingEmployee = await Employee.create(employeeData);

      try {
        const managers = await Employee.find({
          accountRole: "manager",
        })
          .select("_id name employeeId accountRole")
          .lean();

        const io = req.app.get("io");

        if (managers.length > 0) {
          await notifyAllManagers(io, managers, {
            title: "New employee registration",
            message: `${name} (${employeeId}) registered as ${role} and is waiting for your approval.`,
            type: "employee_registered",
          });
        }
      } catch (notificationError) {
        logger.error(
          "Registration notification failed",
          notificationError
        );
      }

      logger.info("Employee registration pending approval", {
        type: "audit",
        action: "employee_register",
        employeeId,
        role,
        ip: req.ip,
      });

      return res.status(201).json({
        success: true,
        message:
          "Registration submitted successfully! Please wait for manager approval before logging in.",
        employee: safeEmployee(pendingEmployee),
      });
    }

    if (!name || !email || !role) {
      return res.status(400).json({
        success: false,
        message: "Enter your full name, email address and role.",
      });
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address.",
      });
    }

    if (await Employee.exists({ email })) {
      return res.status(409).json({
        success: false,
        message:
          "An employee account already exists with this email. Please log in using your Employee ID.",
      });
    }

    let registrationRequest =
      await RegistrationRequest.findOne({ email });

    if (registrationRequest?.status === "pending") {
      return res.status(409).json({
        success: false,
        message:
          "Your registration request is already waiting for manager review.",
      });
    }

    if (registrationRequest?.status === "approved") {
      return res.status(409).json({
        success: false,
        message:
          "This email has already been approved. Please contact your manager.",
      });
    }

    if (registrationRequest) {
      registrationRequest.name = name;
      registrationRequest.role = role;
      registrationRequest.status = "pending";
      registrationRequest.reviewedBy = null;
      registrationRequest.reviewedAt = null;

      await registrationRequest.save();
    } else {
      registrationRequest = await RegistrationRequest.create({
        name,
        email,
        role,
        status: "pending",
      });
    }

    // Notify all managers about the new registration.
    try {
      const managers = await Employee.find({
        accountRole: "manager",
      })
        .select("_id name employeeId accountRole")
        .lean();

      const io = req.app.get("io");

      if (managers.length > 0) {
        await notifyAllManagers(io, managers, {
          title: "New employee registration request",
          message: `${name} (${email}) requested to join as ${role}. Please review the request on the Task Board.`,
          type: "employee_registered",
        });
      } else {
        logger.warn(
          "No managers found for registration notification."
        );
      }
    } catch (notificationError) {
      logger.error(
        "Registration notification failed",
        notificationError
      );
    }

    logger.info("Registration request submitted", {
      type: "audit",
      action: "registration_request",
      name,
      email,
      role,
      requestId: String(registrationRequest._id),
      ip: req.ip,
    });

    return res.status(201).json({
      success: true,
      message:
        "Your registration request has been sent to the manager. Please wait for approval.",
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message:
          "An account or registration request already exists with this Employee ID or email.",
      });
    }

    next(error);
  }
};

// ======================================
// EMPLOYEE LOGOUT
// POST /api/employees/logout
// ======================================

exports.logoutEmployee = async (req, res, next) => {
  try {
    const cookieOpts = getCookieOptions(req);
    res.clearCookie("managerToken", cookieOpts);
    res.clearCookie("employeeToken", cookieOpts);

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

// ======================================
// CURRENT EMPLOYEE
// GET /api/employees/me
// ======================================

exports.getCurrentEmployee = async (req, res, next) => {
  try {
    return res.status(200).json({
      employee: safeEmployee(req.user),
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// GET ALL EMPLOYEES
// GET /api/employees
// ======================================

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

// ======================================
// OLD PENDING EMPLOYEE REQUESTS
// GET /api/employees/pending
// ======================================

exports.getPendingEmployees = async (req, res, next) => {
  try {
    const employees = await Employee.find({
      accountRole: "employee",
      approvalStatus: "pending",
    }).sort({ createdAt: 1 });

    return res.json({
      employees: employees.map(safeEmployee),
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// OLD EMPLOYEE APPROVAL
// PATCH /api/employees/:id/approve
// ======================================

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

    employee.approvalStatus = "approved";

    await employee.save();

    try {
      const io = req.app.get("io");
      await sendNotification(io, employee, {
        title: "Registration approved",
        message: `Welcome ${employee.name}! Your account (${employee.employeeId}) has been approved by the manager. You can now log in.`,
        type: "employee_approved",
      });
    } catch (notificationError) {
      logger.error("Approval notification failed", notificationError);
    }

    logger.info("Employee registration approved", {
      type: "audit",
      action: "employee_approve",
      employeeId: employee.employeeId,
      by: req.user?.employeeId,
    });

    return res.status(200).json({
      success: true,
      message: `${employee.name}'s registration was approved.`,
      employee: safeEmployee(employee),
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// EMPLOYEE REJECTION
// PATCH /api/employees/:id/reject
// ======================================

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

    employee.approvalStatus = "rejected";
    await employee.save();

    try {
      const io = req.app.get("io");
      await sendNotification(io, employee, {
        title: "Registration rejected",
        message: `Hello ${employee.name}, your registration request was not approved by the manager.`,
        type: "employee_rejected",
      });
    } catch (notificationError) {
      logger.error("Rejection notification failed", notificationError);
    }

    logger.info("Employee registration rejected", {
      type: "audit",
      action: "employee_reject",
      employeeId: employee.employeeId,
      by: req.user?.employeeId,
    });

    return res.json({
      success: true,
      message: `${employee.name}'s request was rejected.`,
      employee: safeEmployee(employee),
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// GET EMPLOYEE BY ID
// GET /api/employees/:id
// ======================================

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

// ======================================
// CREATE EMPLOYEE DIRECTLY
// POST /api/employees
// Existing manager functionality preserved.
// ======================================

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
          "Employee ID must be 3 to 20 letters, numbers, - or _.",
      });
    }

    if (employeeId.toLowerCase().startsWith("manager")) {
      return res.status(400).json({
        message: "This Employee ID is not available.",
      });
    }

    if (!checkPassword(password, res)) return;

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

// ======================================
// GET EMAIL REGISTRATION REQUESTS
// GET /api/employees/registration-requests
// ======================================

exports.getRegistrationRequests = async (req, res, next) => {
  try {
    const requests = await RegistrationRequest.find({
      status: "pending",
    }).sort({ createdAt: 1 });

    return res.status(200).json({
      success: true,
      requests,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// APPROVE EMAIL REGISTRATION REQUEST
// POST /api/employees/registration-requests/:requestId/approve
//
// Manager provides ONLY:
// employeeId and password.
//
// Name, email and role come from the request.
// ======================================

exports.approveRegistrationRequest = async (req, res, next) => {
  try {
    const request = await RegistrationRequest.findById(
      req.params.requestId
    );

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Registration request not found.",
      });
    }

    if (request.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: "This registration request has already been reviewed.",
      });
    }

    const employeeId = String(
      req.body.employeeId || ""
    ).trim();

    const password = String(req.body.password || "");

    if (!employeeId || !password) {
      return res.status(400).json({
        success: false,
        message: "Enter Employee ID and password.",
      });
    }

    if (!request.name || !request.role || !request.email) {
      return res.status(400).json({
        success: false,
        message: "The registration request is missing required details.",
      });
    }

    if (!/^[A-Za-z0-9_-]{3,20}$/.test(employeeId)) {
      return res.status(400).json({
        success: false,
        message:
          "Employee ID must be 3 to 20 letters, numbers, - or _.",
      });
    }

    if (employeeId.toLowerCase().startsWith("manager")) {
      return res.status(400).json({
        success: false,
        message: "This Employee ID is not available.",
      });
    }

    if (!checkPassword(password, res)) return;

    const existingEmployee = await Employee.findOne({
      $or: [
        byEmployeeId(employeeId),
        { email: request.email },
      ],
    });

    if (existingEmployee) {
      return res.status(409).json({
        success: false,
        message:
          "This Employee ID or email already belongs to an account.",
      });
    }

    const employee = await Employee.create({
      name: request.name,
      email: request.email,
      employeeId,
      role: request.role,
      accountRole: "employee",
      approvalStatus: "approved",
      skills: [],
      password: await bcrypt.hash(password, 10),
    });

    request.status = "approved";
    request.reviewedBy = req.user?._id || null;
    request.reviewedAt = new Date();

    await request.save();

    try {
      const io = req.app.get("io");
      await sendNotification(io, employee, {
        title: "Registration approved",
        message: `Welcome ${employee.name}! Your account (${employee.employeeId}) has been approved.`,
        type: "employee_approved",
      });
    } catch (notificationError) {
      logger.error("Approval notification failed", notificationError);
    }

    logger.info("Registration approved and employee created", {
      type: "audit",
      action: "registration_approved",
      email: request.email,
      employeeId,
      by: req.user?.employeeId,
    });

    return res.status(201).json({
      success: true,
      message:
        "Registration approved and employee account created successfully.",
      employee: safeEmployee(employee),
      request,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This Employee ID or email already exists.",
      });
    }

    next(error);
  }
};

// ======================================
// REJECT EMAIL REGISTRATION REQUEST
// PATCH /api/employees/registration-requests/:requestId/reject
// ======================================

exports.rejectRegistrationRequest = async (req, res, next) => {
  try {
    const request = await RegistrationRequest.findById(
      req.params.requestId
    );

    if (!request) {
      return res.status(404).json({
        success: false,
        message: "Registration request not found.",
      });
    }

    if (request.status !== "pending") {
      return res.status(409).json({
        success: false,
        message: "This registration request has already been reviewed.",
      });
    }

    request.status = "rejected";
    request.reviewedBy = req.user?._id || null;
    request.reviewedAt = new Date();

    await request.save();

    logger.info("Email registration rejected", {
      type: "audit",
      action: "registration_rejected",
      email: request.email,
      by: req.user?.employeeId,
    });

    return res.status(200).json({
      success: true,
      message: "Registration request rejected successfully.",
      request,
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// UPDATE EMPLOYEE
// PUT /api/employees/:id
// ======================================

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

      if (!checkPassword(newPassword, res)) return;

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

// ======================================
// DELETE EMPLOYEE
// DELETE /api/employees/:id
// ======================================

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
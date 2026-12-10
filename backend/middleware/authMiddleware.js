const jwt = require("jsonwebtoken");
const Employee = require("../models/Employee");

const protect = async (req, res, next) => {
  try {
    const cookies = req.cookies || {};
    const authHeader = req.headers?.authorization || "";

    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : null;

    if (cookies.managerToken && cookies.employeeToken) {
      return res.status(401).json({
        message: "Invalid authentication state. Please login again.",
      });
    }

    let token = null;
    let expectedRole = null;

    if (cookies.managerToken) {
      token = cookies.managerToken;
      expectedRole = "manager";
    } else if (cookies.employeeToken) {
      token = cookies.employeeToken;
      expectedRole = "employee";
    } else if (bearerToken) {
      token = bearerToken;
    }

    if (!token) {
      return res.status(401).json({
        message: "Not authorized. Please login.",
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        message: "Authentication configuration error.",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: "pulseworks-api",
      audience: "pulseworks-client",
    });

    const employee = await Employee.findById(decoded.id)
      .select("-password")
      .lean();

    if (!employee) {
      return res.status(401).json({
        message: "Account not found.",
      });
    }

    const actualRole = String(employee.accountRole || "").toLowerCase();

    if (expectedRole && actualRole !== expectedRole) {
      return res.status(403).json({
        message:
          expectedRole === "manager"
            ? "Employee cookie required."
            : "Manager cookie required.",
      });
    }

    // Some existing tokens may not contain a role.
    // If a role is present, it must match the database account.
    if (
      decoded.role &&
      String(decoded.role).toLowerCase() !== actualRole
    ) {
      return res.status(401).json({
        message: "Account role mismatch. Please login again.",
      });
    }

    req.user = employee;

    return next();
  } catch (error) {
    console.error("Authentication error:", error.message);

    return res.status(401).json({
      message: "Invalid or expired authentication.",
    });
  }
};

const managerOnly = (req, res, next) => {
  if (req.user?.accountRole !== "manager") {
    return res.status(403).json({
      message: "Manager access required.",
    });
  }

  return next();
};

const selfOrManager = (req, res, next) => {
  const isManager = req.user?.accountRole === "manager";

  const isSelf =
    String(req.user?._id) === String(req.params?.id);

  if (!isManager && !isSelf) {
    return res.status(403).json({
      message: "Access denied.",
    });
  }

  return next();
};

module.exports = {
  protect,
  managerOnly,
  selfOrManager,
};
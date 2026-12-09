
const jwt = require("jsonwebtoken");
const Employee = require("../models/Employee");

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";

    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : null;

    const token =
      bearerToken ||
      req.cookies?.managerToken ||
      req.cookies?.employeeToken;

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
      .select("-password");

    if (!employee) {
      return res.status(401).json({
        message: "Account not found.",
      });
    }

    if (decoded.role !== employee.accountRole) {
      return res.status(401).json({
        message: "Account role mismatch. Please login again.",
      });
    }

    req.user = employee;
    next();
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

  next();
};

const selfOrManager = (req, res, next) => {
  const isManager = req.user?.accountRole === "manager";
  const isSelf =
    String(req.user?._id) === String(req.params.id);

  if (!isManager && !isSelf) {
    return res.status(403).json({
      message: "Access denied.",
    });
  }

  next();
};

module.exports = {
  protect,
  managerOnly,
  selfOrManager,
};

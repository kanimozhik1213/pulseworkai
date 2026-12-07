
const jwt = require("jsonwebtoken");
const Employee = require("../models/Employee");

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Access denied. Token required.",
      });
    }

    const token = authHeader.split(" ")[1];

    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: "pulseworks-api",
      audience: "pulseworks-client",
    });

    const employee = await Employee.findById(decoded.id).select("-password");

    if (!employee) {
      return res.status(401).json({
        message: "Account not found.",
      });
    }

    req.user = employee;
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token.",
    });
  }
};

const managerOnly = (req, res, next) => {
  if (!req.user || req.user.accountRole !== "manager") {
    return res.status(403).json({
      message: "Access denied. Manager permission required.",
    });
  }

  next();
};

const selfOrManager = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      message: "Authentication required.",
    });
  }

  const requestedId = req.params.id;

  if (
    req.user.accountRole === "manager" ||
    req.user._id.toString() === requestedId
  ) {
    return next();
  }

  return res.status(403).json({
    message: "You can only access your own profile.",
  });
};

module.exports = {
  protect,
  managerOnly,
  selfOrManager,
};

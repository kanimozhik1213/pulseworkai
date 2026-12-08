const jwt = require("jsonwebtoken");
const Employee = require("../models/Employee");

const protect = async (req, res, next) => {
  try {
    const managerToken = req.cookies?.managerToken;
    const employeeToken = req.cookies?.employeeToken;

    if (managerToken && employeeToken) {
      return res.status(401).json({
        message: "Invalid authentication state. Please login again.",
      });
    }

    const token = managerToken || employeeToken;

    if (!token) {
      return res.status(401).json({
        message: "Not authorized. Please login.",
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
      return res.status(401).json({ message: "Account not found." });
    }

    if (employee.accountRole === "manager" && !managerToken) {
      return res.status(403).json({ message: "Manager cookie required." });
    }

    if (employee.accountRole !== "manager" && !employeeToken) {
      return res.status(403).json({ message: "Employee cookie required." });
    }

    req.user = employee;
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired authentication.",
    });
  }
};

const managerOnly = (req, res, next) => {
  if (req.user?.accountRole !== "manager") {
    return res.status(403).json({ message: "Manager access required." });
  }
  next();
};

const selfOrManager = (req, res, next) => {
  const isManager = req.user?.accountRole === "manager";
  const isSelf = String(req.user?._id) === String(req.params.id);

  if (!isManager && !isSelf) {
    return res.status(403).json({ message: "Access denied." });
  }
  next();
};

module.exports = { protect, managerOnly, selfOrManager };
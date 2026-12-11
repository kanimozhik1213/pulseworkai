
const jwt = require("jsonwebtoken");
const Employee = require("../models/Employee");

const protect = async (req, res, next) => {
  try {
    const cookies = req.cookies || {};
    const authHeader = req.headers?.authorization || "";

    const bearerToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : null;

    let token = null;
    let expectedRole = null;

    // Prefer Bearer token when available.
    if (bearerToken) {
      token = bearerToken;
    } else if (cookies.managerToken && cookies.employeeToken) {
      return res.status(401).json({
        message: "Invalid authentication state. Please login again.",
      });
    } else if (cookies.employeeToken) {
      token = cookies.employeeToken;
      expectedRole = "employee";
    } else if (cookies.managerToken) {
      token = cookies.managerToken;
      expectedRole = "manager";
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

    if (!decoded.id) {
      return res.status(401).json({
        message: "Invalid authentication token.",
      });
    }

    const employee = await Employee.findById(decoded.id)
      .select("-password")
      .lean();

    if (!employee) {
      return res.status(401).json({
        message: "Account not found.",
      });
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

    const actualRole = String(
      employee.accountRole || ""
    ).toLowerCase();

    if (!["manager", "employee"].includes(actualRole)) {
      return res.status(403).json({
        message: "Invalid account role. Contact your manager.",
      });
    }

    // Check that the cookie belongs to the correct account type.
    if (expectedRole && actualRole !== expectedRole) {
      return res.status(403).json({
        message:
          actualRole === "employee"
            ? "Employee cookie required."
            : "Manager cookie required.",
      });
    }

    // Verify the role stored in the JWT.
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
  if (
    String(req.user?.accountRole || "").toLowerCase() !== "manager"
  ) {
    return res.status(403).json({
      message: "Manager access required.",
    });
  }

  return next();
};

const selfOrManager = (req, res, next) => {
  const isManager =
    String(req.user?.accountRole || "").toLowerCase() === "manager";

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

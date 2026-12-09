
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const cookie = require("cookie");

const Employee = require("../models/Employee");
const logger = require("../config/logger");

const createSocketServer = (httpServer) => {
  const allowedOrigins = [
    "https://pulseworkai-final.onrender.com",
    process.env.FRONTEND_URL,
  ].filter(Boolean);

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "DELETE"],
    },
  });

  // Authenticate every socket connection using HttpOnly cookies.
  io.use(async (socket, next) => {
    try {
      const cookieHeader = socket.handshake.headers.cookie || "";
      const cookies = cookie.parse(cookieHeader);

      const managerToken = cookies.managerToken;
      const employeeToken = cookies.employeeToken;

      if (!managerToken && !employeeToken) {
        return next(new Error("Authentication required"));
      }

      if (managerToken && employeeToken) {
        return next(new Error("Invalid authentication cookies"));
      }

      const token = managerToken || employeeToken;

      const decoded = jwt.verify(token, process.env.JWT_SECRET, {
        issuer: "pulseworks-api",
        audience: "pulseworks-client",
      });

      const employee = await Employee.findById(decoded.id).select("-password");

      if (!employee) {
        return next(new Error("User account not found"));
      }

      const actualRole = String(employee.accountRole || "").toLowerCase();

      if (
        (managerToken && actualRole !== "manager") ||
        (employeeToken && actualRole !== "employee")
      ) {
        return next(new Error("Invalid account permissions"));
      }

      socket.user = {
        id: employee._id.toString(),
        employeeId: employee.employeeId,
        name: employee.name,
        role: actualRole,
      };

      next();
    } catch (error) {
      logger.warn("Socket authentication failed", {
        reason: error.message,
      });

      next(new Error("Invalid or expired authentication"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.user;

    logger.info("Socket connected", {
      employeeId: user.employeeId,
      role: user.role,
    });

    socket.join("team");

    if (user.role === "manager") {
      socket.join("managers");
    } else {
      socket.join(`employee:${user.employeeId}`);
    }

    socket.emit("socket:connected", {
      message: "Connected to PulseWorks live updates",
      employeeId: user.employeeId,
      role: user.role,
    });

    socket.on("disconnect", (reason) => {
      logger.info("Socket disconnected", {
        employeeId: user.employeeId,
        reason,
      });
    });
  });

  return io;
};

module.exports = createSocketServer;

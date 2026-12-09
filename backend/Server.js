
require("dotenv").config({
  path: require("path").join(__dirname, "upload", ".env"),
  override: false,
});

// Display unexpected startup errors in Render logs
process.on("uncaughtException", (error) => {
  console.error("UNCAUGHT EXCEPTION:");
  console.error(error);
});

process.on("unhandledRejection", (reason) => {
  console.error("UNHANDLED PROMISE REJECTION:");
  console.error(reason);
});

const http = require("http");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const projectRoutes = require("./routes/projectRoutes");
const employeeRoutes = require("./routes/employeeRoutes");
const taskRoutes = require("./routes/taskRoutes");
const fileRoutes = require("./routes/fileRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

const logger = require("./config/logger");
const requestLogger = require("./middleware/requestLogger");
const connectDB = require("./config/dbConfig");
const createSocketServer = require("./socket/socket");

const app = express();

// Allowed frontend origins
const allowedOrigins = [
  "http://localhost:5173",
  "https://pulseworkai-2mk7.vercel.app",
  process.env.FRONTEND_URL,
].filter(Boolean);

// CORS configuration
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.error("Blocked CORS origin:", origin);

      return callback(
        new Error("Not allowed by CORS: " + origin)
      );
    },

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],
  })
);

// Middleware
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(requestLogger);

// Health check
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "PulseWorks AI Backend is running!",
  });
});

// HTTP server and Socket.IO
const server = http.createServer(app);

const io = createSocketServer(server);
app.set("io", io);

// API routes
app.use("/api/projects", projectRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/files", fileRoutes);
app.use("/api/notifications", notificationRoutes);

// API not found
app.use("/api", (req, res) => {
  logger.warn("Route not found", {
    method: req.method,
    url: req.originalUrl,
  });

  res.status(404).json({
    message: "Route not found.",
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("REQUEST ERROR:", err);

  logger.error(err.message, {
    stack: err.stack,
    method: req.method,
    url: req.originalUrl,
    user: req.user
      ? {
          id: String(req.user._id),
          role: req.user.accountRole,
        }
      : undefined,
  });

  if (err.name === "MulterError") {
    return res.status(400).json({
      message:
        err.code === "LIMIT_FILE_SIZE"
          ? "File must be smaller than 10 MB."
          : err.message,
    });
  }

  if (err.message === "This file type is not allowed.") {
    return res.status(400).json({
      message: err.message,
    });
  }

  if (err.name === "CastError") {
    return res.status(404).json({
      message: "Record not found.",
    });
  }

  res.status(err.status || 500).json({
    message:
      process.env.NODE_ENV === "production"
        ? "Server error."
        : err.message || "Server error.",
  });
});

// Render provides PORT automatically
const PORT = process.env.PORT || 5000;

// Connect database and start server
const startServer = async () => {
  try {
    console.log("Starting PulseWorks AI backend...");
    console.log("Checking MongoDB connection...");

    await connectDB();

    console.log("MongoDB connected successfully!");

    server.listen(PORT, "0.0.0.0", () => {
      console.log(
        "PulseWorks AI backend running on port " + PORT
      );
    });
  } catch (error) {
    console.error("BACKEND STARTUP FAILED:");
    console.error(error);
    process.exit(1);
  }
};

startServer();

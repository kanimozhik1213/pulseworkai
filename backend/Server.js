
require("dotenv").config({
  path: require("path").join(__dirname, "upload", ".env"),
});

const express = require("express");
const cors = require("cors");
const connectDB = require("./config/dbConfig");

const app = express();

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5173",
}));

app.use(express.json());

app.use("/api/employees", require("./routes/employeeRoutes"));
app.use("/api/tasks", require("./routes/taskRoutes"));
app.use("/api/files", require("./routes/fileRoutes"));
app.use("/api/upload", require("./routes/uploadRoutes"));
app.use("/api/ai", require("./routes/aiRoutes"));
app.use((err, req, res, next) => {
  console.error(err);

  if (err.name === "MulterError") {
    return res.status(400).json({
      message:
        err.code === "LIMIT_FILE_SIZE"
          ? "File must be smaller than 10 MB."
          : err.message,
    });
  }

  if (err.message === "This file type is not allowed.") {
    return res.status(400).json({ message: err.message });
  }

  if (err.name === "CastError") {
    return res.status(404).json({ message: "Record not found." });
  }

  res.status(err.status || 500).json({
    message:
      process.env.NODE_ENV === "production"
        ? "Server error."
        : err.message || "Server error.",
  });
});

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
};

startServer();

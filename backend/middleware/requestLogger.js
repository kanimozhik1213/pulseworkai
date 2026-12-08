const logger = require("../config/logger");

const NOISY = [
  { method: "GET", url: "/api/tasks" },
  { method: "GET", url: "/api/notifications" },
  { method: "GET", url: "/api/employees/me" },
];

const isNoisy = (req) =>
  NOISY.some((n) => n.method === req.method && req.originalUrl.split("?")[0] === n.url);

const requestLogger = (req, res, next) => {
  const start = process.hrtime.bigint();

  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;

    const level =
      res.statusCode >= 500 ? "error" :
      res.statusCode >= 400 ? "warn" :
      isNoisy(req) ? "debug" : "info";

    logger.log(level, `${req.method} ${req.originalUrl} ${res.statusCode}`, {
      type: "http",
      method: req.method,
      url: req.originalUrl.split("?")[0],
      status: res.statusCode,
      durationMs: Math.round(ms),
      ip: req.ip,
      user: req.user
        ? { id: String(req.user._id), employeeId: req.user.employeeId, role: req.user.accountRole }
        : undefined,
    });
  });

  next();
};

module.exports = requestLogger;
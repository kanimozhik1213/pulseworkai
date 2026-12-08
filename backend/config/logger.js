const path = require("path");
const fs = require("fs");
const winston = require("winston");
require("winston-daily-rotate-file");

const { combine, timestamp, errors, json, printf, colorize } = winston.format;

const isProd = process.env.NODE_ENV === "production";
const LOG_DIR = path.join(__dirname, "..", "logs");

if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });

// never write secrets into log files
const SENSITIVE = ["password", "token", "authorization", "cookie", "secret"];

const isSensitive = (key) =>
  SENSITIVE.some((s) => key.toLowerCase().includes(s));

const redact = (value, depth = 0) => {
  if (value === null || typeof value !== "object" || depth > 4) return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));

  return Object.fromEntries(
    Object.entries(value).map(([key, val]) => [
      key,
      isSensitive(key) ? "[REDACTED]" : redact(val, depth + 1),
    ])
  );
};

const KEEP = ["level", "message", "timestamp", "stack"];

// Change the same info object. Returning a new object loses Winston's
// hidden level symbol and every log gets dropped.
const redactFormat = winston.format((info) => {
  Object.keys(info).forEach((key) => {
    if (KEEP.includes(key)) return;
    info[key] = isSensitive(key) ? "[REDACTED]" : redact(info[key]);
  });

  return info;
});

// keep only lines whose "type" field matches (audit / http)
const onlyType = (wanted) =>
  winston.format((info) => (info.type === wanted ? info : false))();

const consoleFormat = printf(
  ({ level, message, timestamp: ts, stack, ...meta }) => {
    const extra = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : "";
    return `${ts} ${level}: ${stack || message}${extra}`;
  }
);

const rotate = (filename, options = {}) =>
  new winston.transports.DailyRotateFile({
    dirname: LOG_DIR,
    filename: `${filename}-%DATE%.log`,
    datePattern: "YYYY-MM-DD",
    maxSize: "10m",
    maxFiles: "14d",
    zippedArchive: true,
    ...options,
  });

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || (isProd ? "info" : "debug"),
  format: combine(timestamp(), errors({ stack: true }), redactFormat(), json()),
  defaultMeta: { service: "pulseworks-api" },

  transports: [
    // everything info and above
    rotate("combined", { level: "info" }),

    // errors only
    rotate("error", { level: "error" }),

    // login, logout, task and employee actions only
    rotate("audit", {
      level: "info",
      maxFiles: "30d",
      format: combine(onlyType("audit"), json()),
    }),

    // every HTTP request (polling GETs are debug level, so they are skipped)
    rotate("http", {
      level: "info",
      format: combine(onlyType("http"), json()),
    }),

    new winston.transports.Console({
      format: combine(
        timestamp({ format: "HH:mm:ss" }),
        errors({ stack: true }),
        redactFormat(),
        colorize(),
        consoleFormat
      ),
    }),
  ],

  // crashes (uncaughtException) go to exceptions-DATE.log
  exceptionHandlers: [rotate("exceptions")],

  // unhandled promise rejections go to rejections-DATE.log
  rejectionHandlers: [rotate("rejections")],

  // exit after logging an uncaught exception
  exitOnError: true,
});

module.exports = logger;
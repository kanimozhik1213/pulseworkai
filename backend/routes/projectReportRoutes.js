
const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const {
  protect,
  managerOnly,
} = require("../middleware/authMiddleware");

const upload = require("../middleware/uploadMiddleware");

const {
  uploadProjectReport,
  getProjectReports,
  askProjectReportAI,
} = require("../controller/projectReportController");

router.use(protect);

// Validate project ID
router.param("projectId", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid project ID.",
    });
  }

  next();
});

// Manager uploads a report
router.post(
  "/:projectId",
  managerOnly,
  upload.single("file"),
  uploadProjectReport
);

// Project members view reports
router.get(
  "/:projectId",
  getProjectReports
);

// Project members ask AI questions
router.post(
  "/:projectId/ask",
  askProjectReportAI
);

module.exports = router;

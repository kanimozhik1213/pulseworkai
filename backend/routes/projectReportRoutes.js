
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
  deleteProjectReport,
} = require("../controller/projectReportController");

router.use(protect);

router.param("projectId", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid project ID.",
    });
  }

  next();
});

// Manager uploads report
router.post(
  "/:projectId",
  managerOnly,
  upload.single("file"),
  uploadProjectReport
);

// Manager and project members view reports
router.get(
  "/:projectId",
  getProjectReports
);

// Project members ask questions using RAG
router.post(
  "/:projectId/ask",
  askProjectReportAI
);

// Manager deletes report and Pinecone vectors
router.delete(
  "/:projectId/:reportId",
  managerOnly,
  deleteProjectReport
);

module.exports = router;

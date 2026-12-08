
const express = require("express");
const router = express.Router();

const upload = require("../middleware/uploadMiddleware");

const {
  protect,
  managerOnly,
} = require("../middleware/authMiddleware");

const {
  uploadProfileImage,
  uploadEmployeeDocument,
  getEmployeeDocuments,
  deleteFile,
} = require("../controller/fileController");

// All file routes require login.
router.use(protect);

// Employee can upload their own profile image.
// Manager can also upload an employee's profile image.
router.post(
  "/profile/:employeeId",
  upload.single("file"),
  uploadProfileImage
);

// Only manager can upload employee reports.
router.post(
  "/document/:employeeId",
  managerOnly,
  upload.single("file"),
  uploadEmployeeDocument
);

// Manager can view any employee's reports.
// Employee can view only their own reports.
router.get("/employee/:employeeId", getEmployeeDocuments);

// Only manager can delete files.
router.delete("/:id", managerOnly, deleteFile);

module.exports = router;

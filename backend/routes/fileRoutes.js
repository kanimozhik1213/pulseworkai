const express = require("express");
const router = express.Router();

const upload = require("../middleware/uploadMiddleware");

const {
  uploadProfileImage,
  uploadEmployeeDocument,
  getEmployeeDocuments,
  deleteFile,
} = require("../controller/fileController");

router.post("/profile/:employeeId", upload.single("file"), uploadProfileImage);
router.post("/document/:employeeId", upload.single("file"), uploadEmployeeDocument);
router.get("/employee/:employeeId", getEmployeeDocuments);
router.delete("/:id", deleteFile);

module.exports = router;
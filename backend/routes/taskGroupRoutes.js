
const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const taskGroupController = require("../controller/taskGroupController");

router.use(protect);

router.get("/", taskGroupController.getTaskGroups);
router.post("/", taskGroupController.createTaskGroup);
router.delete("/:id", taskGroupController.deleteTaskGroup);

module.exports = router;

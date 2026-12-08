const express = require("express");
const router = express.Router();

const { protect, managerOnly } = require("../middleware/authMiddleware");
const taskController = require("../controller/taskController");

router.use(protect);

router.get("/", taskController.getTasks);
router.get("/:id", taskController.getTaskById);

// manager only
router.post("/", managerOnly, taskController.createTask);
router.put("/:id", managerOnly, taskController.updateTask);
router.delete("/:id", managerOnly, taskController.deleteTask);
router.patch("/:id/approve", managerOnly, taskController.approveTask);
router.patch("/:id/revision", managerOnly, taskController.requestRevision);

// manager, or the employee who owns the task
router.patch("/:id/status", taskController.updateTaskStatus);
router.patch("/:id/subtasks/:subId", taskController.toggleSubtask);

// employees only (checked inside the controller)
router.patch("/:id/claim", taskController.claimTask);
router.patch("/:id/submit", taskController.submitTask);

module.exports = router;
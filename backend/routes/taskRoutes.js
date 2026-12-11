
const express = require("express");
const router = express.Router();

const {
  protect,
  managerOnly,
} = require("../middleware/authMiddleware");

const taskController = require("../controller/taskController");

router.use(protect);

router.get("/", taskController.getTasks);
router.get("/:id", taskController.getTaskById);

// Manager routes
router.post("/", managerOnly, taskController.createTask);
router.put("/:id", managerOnly, taskController.updateTask);
router.delete("/:id", managerOnly, taskController.deleteTask);

// Approval workflow
router.post("/:id/approve", managerOnly, taskController.approveTask);
router.post("/:id/revision", managerOnly, taskController.requestRevision);

// Task status
router.patch("/:id/status", taskController.updateTaskStatus);

// Subtasks
router.patch("/:id/subtasks/:subId", taskController.toggleSubtask);

// Employee actions
router.patch("/:id/claim", taskController.claimTask);
router.post("/:id/submit", taskController.submitTask);

module.exports = router;

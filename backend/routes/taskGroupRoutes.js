
const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const taskGroupController = require("../controller/taskGroupController");

// All task-group routes require login.
router.use(protect);

// Get all groups available to the logged-in user.
router.get("/", taskGroupController.getTaskGroups);

// Create a new team.
router.post("/", taskGroupController.createTaskGroup);

// Get activity history for a particular team.
router.get(
  "/:id/activities",
  taskGroupController.getTeamActivities
);

// Delete a team.
router.delete("/:id", taskGroupController.deleteTaskGroup);

module.exports = router;

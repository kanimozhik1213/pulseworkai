
const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const { protect, managerOnly } = require("../middleware/authMiddleware");
const projectController = require("../controller/projectController");

router.use(protect);

// Validate project ID for routes that use :id
router.param("id", (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({
      message: "Invalid project ID.",
    });
  }

  next();
});

// Project employees
router.get(
  "/employees",
  projectController.getProjectEmployees
);

// Project CRUD
router.get(
  "/",
  projectController.getProjects
);

router.post(
  "/",
  managerOnly,
  projectController.createProject
);

router.get(
  "/:id",
  projectController.getProjectById
);

router.put(
  "/:id",
  managerOnly,
  projectController.updateProject
);

router.delete(
  "/:id",
  managerOnly,
  projectController.deleteProject
);

// Project milestones
router.post(
  "/:id/milestones",
  managerOnly,
  projectController.addMilestone
);

router.delete(
  "/:id/milestones/:milestoneId",
  managerOnly,
  projectController.removeMilestone
);

router.patch(
  "/:id/milestones/:milestoneId",
  projectController.toggleMilestone
);

// Project status
router.patch(
  "/:id/status",
  projectController.updateStatus
);

// Project team tasks
router.post(
  "/:id/tasks",
  managerOnly,
  projectController.createTeamTask
);

router.put(
  "/:id/tasks/:taskId",
  managerOnly,
  projectController.updateTeamTask
);

router.patch(
  "/:id/tasks/:taskId/status",
  projectController.updateTeamTaskStatus
);

module.exports = router;

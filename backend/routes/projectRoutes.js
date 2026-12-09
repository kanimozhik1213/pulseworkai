
const express = require("express");
const router = express.Router();

const { protect, managerOnly } = require("../middleware/authMiddleware");
const projectController = require("../controller/projectController");

router.use(protect);

// Employee directory for selecting project members
router.get("/employees", projectController.getProjectEmployees);

// Project listing and details
router.get("/", projectController.getProjects);
router.get("/:id", projectController.getProjectById);

// Managers and employees can create projects
router.post("/", projectController.createProject);

// Permissions are checked inside the controller
router.put("/:id", projectController.updateProject);
router.delete("/:id", projectController.deleteProject);

// Manager-only milestone management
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

// Project members and managers
router.patch(
  "/:id/milestones/:milestoneId",
  projectController.toggleMilestone
);

router.patch("/:id/status", projectController.updateStatus);

module.exports = router;

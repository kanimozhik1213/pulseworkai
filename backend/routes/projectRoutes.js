const express = require("express");
const router = express.Router();

const { protect, managerOnly } = require("../middleware/authMiddleware");
const projectController = require("../controller/projectController");

router.use(protect);

router.get("/", projectController.getProjects);
router.get("/:id", projectController.getProjectById);

// manager only
router.post("/", managerOnly, projectController.createProject);
router.put("/:id", managerOnly, projectController.updateProject);
router.delete("/:id", managerOnly, projectController.deleteProject);
router.post("/:id/milestones", managerOnly, projectController.addMilestone);
router.delete(
  "/:id/milestones/:milestoneId",
  managerOnly,
  projectController.removeMilestone
);

// manager, or a member of the project (checked inside the controller)
router.patch(
  "/:id/milestones/:milestoneId",
  projectController.toggleMilestone
);
router.patch("/:id/status", projectController.updateStatus);

module.exports = router;


const mongoose = require("mongoose");

const TaskGroup = require("../models/TaskGroup");
const Employee = require("../models/Employee");
const Task = require("../models/Task");
const Project = require("../models/Project");
const TeamActivity = require("../models/TeamActivity");

// Check whether the logged-in user is a manager
const isManager = (user) => {
  return (
    String(user?.accountRole || "").toLowerCase() === "manager" ||
    user?.isManager === true
  );
};

// Get logged-in user's MongoDB ID
const getUserId = (user) => {
  return user?._id || user?.id || user?.employeeId;
};

// GET /api/task-groups
// Manager can see all groups.
// Employees can see only their groups.
exports.getTaskGroups = async (req, res) => {
  try {
    const userId = getUserId(req.user);

    const filter = isManager(req.user)
      ? {}
      : { members: userId };

    const groups = await TaskGroup.find(filter)
      .populate("members", "name employeeId role profileImage")
      .populate("createdBy", "name employeeId")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      groups,
    });
  } catch (error) {
    console.error("Get task groups:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load task groups",
    });
  }
};

// POST /api/task-groups
// Create a new team.
exports.createTaskGroup = async (req, res) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only managers can create teams",
      });
    }

    const { name } = req.body;

    // Accept either memberIds or members from frontend
    const submittedMembers = req.body.memberIds ?? req.body.members;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Team name is required",
      });
    }

    if (
      !Array.isArray(submittedMembers) ||
      submittedMembers.length < 2
    ) {
      return res.status(400).json({
        success: false,
        message: "Select at least two employees",
      });
    }

    const uniqueMembers = [
      ...new Set(submittedMembers.map((id) => String(id))),
    ];

    const invalidIds = uniqueMembers.some(
      (id) => !mongoose.isValidObjectId(id)
    );

    if (invalidIds) {
      return res.status(400).json({
        success: false,
        message: "One or more employee IDs are invalid",
      });
    }

    const employees = await Employee.find({
      _id: { $in: uniqueMembers },
      accountRole: "employee",
      approvalStatus: { $nin: ["pending", "rejected"] },
    }).select("_id");

    if (employees.length !== uniqueMembers.length) {
      return res.status(400).json({
        success: false,
        message: "One or more selected employees are invalid or not approved",
      });
    }

    const group = await TaskGroup.create({
      name: name.trim(),
      members: uniqueMembers,
      createdBy: getUserId(req.user),
    });

    const populatedGroup = await TaskGroup.findById(group._id)
      .populate("members", "name employeeId role profileImage")
      .populate("createdBy", "name employeeId");

    return res.status(201).json({
      success: true,
      message: "Team created successfully",
      group: populatedGroup,
    });
  } catch (error) {
    console.error("Create task group:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create team",
    });
  }
};

// GET /api/task-groups/:id/activities
// Load activity history for a team.
exports.getTeamActivities = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = getUserId(req.user);

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const group = await TaskGroup.findById(id);

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Task group not found",
      });
    }

    const isMember = group.members.some(
      (memberId) => String(memberId) === String(userId)
    );

    if (!isManager(req.user) && !isMember) {
      return res.status(403).json({
        success: false,
        message: "You are not a member of this team",
      });
    }

    const activities = await TeamActivity.find({
      group: id,
    })
      .populate("employee", "name employeeId")
      .populate("relatedTask", "title status")
      .sort({ createdAt: -1 })
      .limit(100);

    return res.status(200).json({
      success: true,
      activities,
    });
  } catch (error) {
    console.error("Get team activities:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load team activities",
    });
  }
};

// DELETE /api/task-groups/:id
// Delete a team if it has no assigned tasks.
exports.deleteTaskGroup = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID",
      });
    }

    const group = await TaskGroup.findById(id);

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Task group not found",
      });
    }

    const userId = getUserId(req.user);

    const isCreator =
      String(group.createdBy) === String(userId);

    if (!isManager(req.user) && !isCreator) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to delete this team",
      });
    }

    const assignedTasks = await Task.exists({
      assignedGroup: id,
    });

    if (assignedTasks) {
      return res.status(400).json({
        success: false,
        message:
          "This team has assigned tasks. Remove or reassign those tasks before deleting the team.",
      });
    }

    const linkedProject = await Project.exists({
      taskGroupId: id,
    });

    if (linkedProject) {
      return res.status(400).json({
        success: false,
        message:
          "This team is linked to a group project. Delete or unlink the project before deleting the team.",
      });
    }

    await TaskGroup.findByIdAndDelete(id);

    // Remove activity history belonging to the deleted team.
    await TeamActivity.deleteMany({
      group: id,
    });

    return res.status(200).json({
      success: true,
      message: "Team deleted successfully",
    });
  } catch (error) {
    console.error("Delete task group:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete team",
    });
  }
};

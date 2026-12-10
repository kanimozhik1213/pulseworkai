
const mongoose = require("mongoose");
const TaskGroup = require("../models/TaskGroup");
const Employee = require("../models/Employee");

const isManager = (user) =>
  user?.accountRole === "manager" ||
  user?.role?.toLowerCase() === "manager";

const getUserId = (user) =>
  user?._id || user?.id;

exports.getTaskGroups = async (req, res) => {
  try {
    const userId = getUserId(req.user);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const filter = isManager(req.user)
      ? {}
      : { members: userId };

    const groups = await TaskGroup.find(filter)
      .populate("members", "name employeeId role profileImage")
      .populate("createdBy", "name employeeId")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: groups.length,
      groups,
    });
  } catch (error) {
    console.error("Get task groups:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch task groups",
    });
  }
};

exports.createTaskGroup = async (req, res) => {
  try {
    const { name, members } = req.body;
    const creatorId = getUserId(req.user);

    if (!creatorId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Group name is required",
      });
    }

    if (!Array.isArray(members) || members.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Select at least two employees",
      });
    }

    if (!members.every((id) => mongoose.isValidObjectId(id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    const uniqueMembers = [...new Set([
      ...members.map(String),
      String(creatorId),
    ])];

    const employees = await Employee.find({
      _id: { $in: uniqueMembers },
      accountRole: "employee",
    }).select("_id");

    // Only employee accounts may be group members.
    if (employees.length !== uniqueMembers.length) {
      return res.status(400).json({
        success: false,
        message: "One or more selected employees do not exist",
      });
    }

    const group = await TaskGroup.create({
      name: name.trim(),
      members: uniqueMembers,
      createdBy: creatorId,
    });

    const populatedGroup = await TaskGroup.findById(group._id)
      .populate("members", "name employeeId role profileImage")
      .populate("createdBy", "name employeeId");

    return res.status(201).json({
      success: true,
      message: "Task group created successfully",
      group: populatedGroup,
    });
  } catch (error) {
    console.error("Create task group:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create task group",
    });
  }
};

exports.deleteTaskGroup = async (req, res) => {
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

    const isCreator = String(group.createdBy) === String(userId);

    if (!isManager(req.user) && !isCreator) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete this group",
      });
    }

    // Prevent deleting a group that still has assigned tasks.
    const Task = require("../models/Task");

    const assignedTasks = await Task.exists({
      assignedGroup: group._id,
    });

    if (assignedTasks) {
      return res.status(409).json({
        success: false,
        message: "This group has assigned tasks and cannot be deleted",
      });
    }

    await group.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Task group deleted successfully",
    });
  } catch (error) {
    console.error("Delete task group:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete task group",
    });
  }
};

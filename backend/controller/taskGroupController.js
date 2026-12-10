
const mongoose = require("mongoose");

const TaskGroup = require("../models/TaskGroup");
const Employee = require("../models/Employee");
const Task = require("../models/Task");

const isManager = (user) =>
  user?.accountRole === "manager" ||
  user?.role?.toLowerCase() === "manager";

const getUserId = (user) => user?._id || user?.id;

/* ---------------- GET ALL TASK GROUPS ---------------- */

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

/* ---------------- CREATE TASK GROUP ---------------- */

exports.createTaskGroup = async (req, res) => {
  try {
    const creatorId = getUserId(req.user);

    if (!creatorId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!isManager(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only managers can create task groups",
      });
    }

    // Accept memberIds from the frontend.
    // Also support members for backward compatibility.
    const name = String(req.body.name || "").trim();

    const submittedMembers =
      req.body.memberIds ?? req.body.members;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Group name is required",
      });
    }

    if (!Array.isArray(submittedMembers)) {
      return res.status(400).json({
        success: false,
        message: "Please select at least two employees",
      });
    }

    // Remove duplicate IDs and empty values.
    const uniqueMembers = [
      ...new Set(
        submittedMembers
          .filter(Boolean)
          .map((id) => String(id).trim())
      ),
    ];

    if (uniqueMembers.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Select at least two employees",
      });
    }

    // Validate MongoDB IDs.
    if (
      !uniqueMembers.every((id) =>
        mongoose.isValidObjectId(id)
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    // Confirm every selected ID belongs to an employee account.
    const employees = await Employee.find({
      _id: { $in: uniqueMembers },
      accountRole: "employee",
    }).select("_id");

    if (employees.length !== uniqueMembers.length) {
      return res.status(400).json({
        success: false,
        message: "One or more selected employees do not exist",
      });
    }

    // Create the group with all selected employees.
    const group = await TaskGroup.create({
      name,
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

/* ---------------- DELETE TASK GROUP ---------------- */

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

    const isCreator =
      String(group.createdBy) === String(userId);

    if (!isManager(req.user) && !isCreator) {
      return res.status(403).json({
        success: false,
        message: "You cannot delete this group",
      });
    }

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

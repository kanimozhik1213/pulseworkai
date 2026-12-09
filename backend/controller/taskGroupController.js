const TaskGroup = require("../models/TaskGroup");
const Employee = require("../models/Employee");

exports.getTaskGroups = async (req, res) => {
  try {
    const filter =
      req.user.accountRole === "manager"
        ? {}
        : { members: req.user._id };

    const groups = await TaskGroup.find(filter)
      .populate("members", "name employeeId role profileImage")
      .populate("createdBy", "name employeeId")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      groups,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to load task groups",
      error: error.message,
    });
  }
};

exports.createTaskGroup = async (req, res) => {
  try {
    const { name, memberIds } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        message: "Group name is required",
      });
    }

    if (!Array.isArray(memberIds) || memberIds.length < 2) {
      return res.status(400).json({
        message: "Select at least two employees",
      });
    }

    const uniqueIds = [...new Set(memberIds.map(String))];

    const employees = await Employee.find({
      _id: { $in: uniqueIds },
      accountRole: "employee",
    }).select("_id");

    if (employees.length !== uniqueIds.length) {
      return res.status(400).json({
        message: "One or more selected employees are invalid",
      });
    }

    const group = await TaskGroup.create({
      name: name.trim(),
      members: employees.map((employee) => employee._id),
      createdBy: req.user._id,
    });

    const populatedGroup = await TaskGroup.findById(group._id)
      .populate("members", "name employeeId role profileImage")
      .populate("createdBy", "name employeeId");

    res.status(201).json({
      success: true,
      message: "Task group created successfully",
      group: populatedGroup,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to create task group",
      error: error.message,
    });
  }
};

exports.deleteTaskGroup = async (req, res) => {
  try {
    const group = await TaskGroup.findById(req.params.id);

    if (!group) {
      return res.status(404).json({
        message: "Task group not found",
      });
    }

    if (
      req.user.accountRole !== "manager" &&
      String(group.createdBy) !== String(req.user._id)
    ) {
      return res.status(403).json({
        message: "You cannot delete this group",
      });
    }

    await group.deleteOne();

    res.status(200).json({
      success: true,
      message: "Task group deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to delete task group",
      error: error.message,
    });
  }
};
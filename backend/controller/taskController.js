
const mongoose = require("mongoose");

const Task = require("../models/Task");
const Employee = require("../models/Employee");
const TaskGroup = require("../models/TaskGroup");
const TeamActivity = require("../models/TeamActivity");

const logger = require("../config/logger");

const {
  sendNotification,
  notifyAllEmployees,
  notifyAllManagers,
} = require("../utils/sendNotification");

const STATUS_LABEL = {
  todo: "To-Do",
  inprogress: "In Progress",
  pending_approval: "Pending Approval",
  revision_requested: "Correction Requested",
  done: "Done",
};

const MOVABLE = ["todo", "inprogress"];

const ALL_STATUSES = [
  "todo",
  "inprogress",
  "pending_approval",
  "revision_requested",
  "done",
];

const PRIORITIES = ["Low", "Medium", "High"];
const PERSON_FIELDS = "name employeeId accountRole";

const isManager = (user) =>
  String(user?.accountRole || "").toLowerCase() === "manager";

const sameId = (a, b) => String(a || "") === String(b || "");

const getIo = (req) => {
  return req.io || req.app?.get?.("io") || null;
};

const getUserId = (user) => user?._id || user?.id;

const serializeTask = (task) => {
  const t = task.toObject ? task.toObject() : task;

  return {
    id: String(t._id),
    title: t.title,
    description: t.description || "",
    priority: t.priority,
    status: t.status,
    correctionMessage: t.correctionMessage || "",
    submittedAt: t.submittedAt || null,
    completedAt: t.completedAt || null,
    dueDate: t.dueDate || "",
    tags: t.tags || [],

    assignedTo: t.assignedTo
      ? String(t.assignedTo._id || t.assignedTo)
      : null,

    assignedGroup: t.assignedGroup
      ? String(t.assignedGroup._id || t.assignedGroup)
      : null,

    submittedBy: t.submittedBy
      ? String(t.submittedBy._id || t.submittedBy)
      : null,

    subtasks: (t.subtasks || []).map((s) => ({
      id: String(s._id),
      text: s.text,
      done: !!s.done,
    })),

    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
};

const cleanTags = (tags) =>
  (Array.isArray(tags) ? tags : [])
    .map((tag) => String(tag).trim())
    .filter(Boolean);

const cleanSubtasks = (subtasks) =>
  (Array.isArray(subtasks) ? subtasks : [])
    .map((s) => ({
      text: String(s?.text || "").trim(),
      done: !!s?.done,
    }))
    .filter((s) => s.text);

const safely = (job) => {
  Promise.resolve()
    .then(job)
    .catch((error) =>
      logger.error("Realtime/notification error", {
        message: error.message,
        stack: error.stack,
      })
    );
};

const findEmployee = (id) =>
  Employee.findOne({
    _id: id,
    accountRole: "employee",
    approvalStatus: { $nin: ["pending", "rejected"] },
  })
    .select(PERSON_FIELDS)
    .lean();

const loadPerson = (id) =>
  Employee.findById(id).select(PERSON_FIELDS).lean();

const loadManagers = () =>
  Employee.find({ accountRole: "manager" })
    .select(PERSON_FIELDS)
    .lean();

const loadGroupMembers = async (groupId) => {
  if (!groupId) return [];

  const group = await TaskGroup.findById(groupId).select("members");

  if (!group) return [];

  return Employee.find({
    _id: { $in: group.members },
    accountRole: "employee",
    approvalStatus: { $nin: ["pending", "rejected"] },
  })
    .select(PERSON_FIELDS)
    .lean();
};

const isGroupMember = async (groupId, userId) => {
  if (!groupId || !userId) return false;

  return !!(await TaskGroup.exists({
    _id: groupId,
    members: userId,
  }));
};

const canWorkOnTask = async (task, userId) => {
  if (task.assignedTo) {
    return sameId(task.assignedTo, userId);
  }

  if (task.assignedGroup) {
    return isGroupMember(task.assignedGroup, userId);
  }

  return false;
};

const canViewTask = async (task, userId) => {
  if (await canWorkOnTask(task, userId)) {
    return true;
  }

  return (
    !task.assignedTo &&
    !task.assignedGroup &&
    task.status === "todo"
  );
};

const createTeamActivity = async (
  task,
  employeeId,
  type,
  message
) => {
  if (!task?.assignedGroup || !employeeId) return;

  await TeamActivity.create({
    group: task.assignedGroup,
    employee: employeeId,
    type,
    message,
    relatedTask: task._id,
  });
};

const emitTask = (io, event, task, assignee) => {
  if (!io) return;

  if (task.assignedGroup) {
    io.to("managers")
      .to(`group:${String(task.assignedGroup)}`)
      .emit(event, serializeTask(task));

    return;
  }

  let target = io.to("managers");

  target = assignee
    ? target.to(`employee:${assignee.employeeId}`)
    : target.to("team");

  target.emit(event, serializeTask(task));
};

const emitTaken = (io, task) => {
  if (!io || !task.assignedTo) return;

  io.emit("task:taken", {
    id: String(task._id),
    assigneeId: String(task.assignedTo),
  });
};

const notifyGroupMembers = async (io, groupId, notification) => {
  const members = await loadGroupMembers(groupId);

  await Promise.all(
    members.map((member) =>
      sendNotification(io, member, notification)
    )
  );
};

/* =====================================================
   READ TASKS
===================================================== */

// GET /api/tasks
exports.getTasks = async (req, res, next) => {
  try {
    let filter = {};

    if (!isManager(req.user)) {
      const userId = getUserId(req.user);

      const groups = await TaskGroup.find({
        members: userId,
      }).select("_id");

      const groupIds = groups.map((group) => group._id);

      filter = {
        $or: [
          { assignedTo: userId },
          { assignedGroup: { $in: groupIds } },
          {
            assignedTo: null,
            assignedGroup: null,
            status: "todo",
          },
        ],
      };
    }

    const tasks = await Task.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      tasks: tasks.map(serializeTask),
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/tasks/:id
exports.getTaskById = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        message: "Task not found.",
      });
    }

    const allowed =
      isManager(req.user) ||
      (await canViewTask(task, getUserId(req.user)));

    if (!allowed) {
      return res.status(403).json({
        message: "Access denied.",
      });
    }

    return res.json({
      task: serializeTask(task),
    });
  } catch (error) {
    next(error);
  }
};

/* =====================================================
   CREATE TASK
===================================================== */

// POST /api/tasks
exports.createTask = async (req, res, next) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        message: "Manager access required.",
      });
    }

    const title = String(req.body.title || "").trim();

    if (title.length < 3) {
      return res.status(400).json({
        message: "Task title must contain at least 3 characters.",
      });
    }

    let assignee = null;
    let assignedGroup = null;

    if (req.body.assignedTo) {
      assignee = await findEmployee(req.body.assignedTo);

      if (!assignee) {
        return res.status(400).json({
          message: "Selected employee not found.",
        });
      }
    }

    if (req.body.assignedGroup) {
      if (!mongoose.isValidObjectId(req.body.assignedGroup)) {
        return res.status(400).json({
          message: "Invalid team ID.",
        });
      }

      assignedGroup = await TaskGroup.findById(
        req.body.assignedGroup
      );

      if (!assignedGroup) {
        return res.status(404).json({
          message: "Selected team not found.",
        });
      }

      if (
        assignee &&
        !assignedGroup.members.some((member) =>
          sameId(member, assignee._id)
        )
      ) {
        return res.status(400).json({
          message:
            "The selected employee is not a member of this team.",
        });
      }
    }

    const task = await Task.create({
      title,
      description: String(req.body.description || "").trim(),

      priority: PRIORITIES.includes(req.body.priority)
        ? req.body.priority
        : "Medium",

      dueDate: String(req.body.dueDate || ""),
      tags: cleanTags(req.body.tags),
      subtasks: cleanSubtasks(req.body.subtasks),

      assignedTo: assignee ? assignee._id : null,
      assignedGroup: assignedGroup ? assignedGroup._id : null,

      createdBy: getUserId(req.user),
    });

    const io = getIo(req);

    emitTask(io, "task:created", task, assignee);

    logger.info("Task created", {
      type: "audit",
      action: "task_create",
      taskId: String(task._id),
      title: task.title,
      assignedTo: assignee ? assignee.employeeId : "open",
      assignedGroup: assignedGroup
        ? String(assignedGroup._id)
        : null,
      by: req.user.employeeId,
    });

    res.status(201).json({
      message: "Task created.",
      task: serializeTask(task),
    });

    safely(async () => {
      if (assignedGroup) {
        await createTeamActivity(
          task,
          getUserId(req.user),
          "task_created",
          `${req.user.name} created the team task "${task.title}".`
        );

        await notifyGroupMembers(io, assignedGroup._id, {
          title: "New team task",
          message: `"${task.title}" was assigned to your team.`,
          type: "task_assigned",
          relatedTask: task._id,
        });

        return;
      }

      if (assignee) {
        await sendNotification(io, assignee, {
          title: "New task assigned",
          message: `${req.user.name} assigned you "${task.title}"`,
          type: "task_assigned",
          relatedTask: task._id,
        });
      } else {
        const employees = await Employee.find({
          accountRole: "employee",
        })
          .select(PERSON_FIELDS)
          .lean();

        await notifyAllEmployees(io, employees, {
          title: "New open task",
          message: `"${task.title}" is open. Take it if you are available.`,
          type: "task_open",
          relatedTask: task._id,
        });
      }
    });
  } catch (error) {
    next(error);
  }
};

/* =====================================================
   UPDATE TASK
===================================================== */

// PUT /api/tasks/:id
exports.updateTask = async (req, res, next) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        message: "Manager access required.",
      });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        message: "Task not found.",
      });
    }

    const oldAssigneeId = task.assignedTo
      ? String(task.assignedTo)
      : null;

    const oldGroupId = task.assignedGroup
      ? String(task.assignedGroup)
      : null;

    const oldDueDate = task.dueDate || "";
    const oldStatus = task.status;

    let newAssignee = null;
    let newGroup = null;

    if (Object.prototype.hasOwnProperty.call(req.body, "title")) {
      const title = String(req.body.title || "").trim();

      if (title.length < 3) {
        return res.status(400).json({
          message: "Task title must contain at least 3 characters.",
        });
      }

      task.title = title;
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "description")) {
      task.description = String(req.body.description || "").trim();
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "priority")) {
      if (!PRIORITIES.includes(req.body.priority)) {
        return res.status(400).json({
          message: "Invalid task priority.",
        });
      }

      task.priority = req.body.priority;
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "dueDate")) {
      task.dueDate = String(req.body.dueDate || "");
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "tags")) {
      task.tags = cleanTags(req.body.tags);
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "subtasks")) {
      task.subtasks = cleanSubtasks(req.body.subtasks);
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "assignedTo")) {
      if (req.body.assignedTo) {
        newAssignee = await findEmployee(req.body.assignedTo);

        if (!newAssignee) {
          return res.status(400).json({
            message: "Selected employee not found.",
          });
        }

        task.assignedTo = newAssignee._id;
      } else {
        task.assignedTo = null;
      }
    } else if (task.assignedTo) {
      newAssignee = await loadPerson(task.assignedTo);
    }

    if (
      Object.prototype.hasOwnProperty.call(req.body, "assignedGroup")
    ) {
      if (req.body.assignedGroup) {
        if (!mongoose.isValidObjectId(req.body.assignedGroup)) {
          return res.status(400).json({
            message: "Invalid team ID.",
          });
        }

        newGroup = await TaskGroup.findById(req.body.assignedGroup);

        if (!newGroup) {
          return res.status(404).json({
            message: "Selected team not found.",
          });
        }

        task.assignedGroup = newGroup._id;
      } else {
        task.assignedGroup = null;
      }
    } else if (task.assignedGroup) {
      newGroup = await TaskGroup.findById(task.assignedGroup);
    }

    if (
      newAssignee &&
      newGroup &&
      !newGroup.members.some((member) =>
        sameId(member, newAssignee._id)
      )
    ) {
      return res.status(400).json({
        message: "The selected employee is not a member of this team.",
      });
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "status")) {
      const status = req.body.status;

      if (!ALL_STATUSES.includes(status)) {
        return res.status(400).json({
          message: "Invalid task status.",
        });
      }

      task.status = status;

      if (status === "done") {
        task.completedAt = new Date();
      } else {
        task.completedAt = null;
      }

      if (status !== "pending_approval") {
        task.correctionMessage = "";
      }
    }

    await task.save();

    const io = getIo(req);

    const finalAssignee = task.assignedTo
      ? await loadPerson(task.assignedTo)
      : null;

    emitTask(io, "task:updated", task, finalAssignee);

    // Notify clients when an open task is assigned to an employee.
    if (
      !oldAssigneeId &&
      task.assignedTo &&
      !oldGroupId &&
      !task.assignedGroup
    ) {
      emitTaken(io, task);
    }

    logger.info("Task updated", {
      type: "audit",
      action: "task_update",
      taskId: String(task._id),
      status: task.status,
      by: req.user.employeeId,
    });

    res.json({
      message: "Task updated successfully.",
      task: serializeTask(task),
    });

    safely(async () => {
      const newAssigneeId = task.assignedTo
        ? String(task.assignedTo)
        : null;

      const newGroupId = task.assignedGroup
        ? String(task.assignedGroup)
        : null;

      if (
        newAssigneeId &&
        newAssigneeId !== oldAssigneeId &&
        finalAssignee
      ) {
        await sendNotification(io, finalAssignee, {
          title: "Task assigned",
          message: `Manager assigned you "${task.title}".`,
          type: "task_assigned",
          relatedTask: task._id,
        });
      }

      if (newGroupId && newGroupId !== oldGroupId) {
        await notifyGroupMembers(io, newGroupId, {
          title: "Team task assigned",
          message: `"${task.title}" was assigned to your team.`,
          type: "task_assigned",
          relatedTask: task._id,
        });
      }

      if (
        oldAssigneeId &&
        oldAssigneeId !== newAssigneeId
      ) {
        const oldEmployee = await loadPerson(oldAssigneeId);

        if (oldEmployee) {
          await sendNotification(io, oldEmployee, {
            title: "Task assignment changed",
            message: `The assignment for "${task.title}" has changed.`,
            type: "task_updated",
            relatedTask: task._id,
          });
        }
      }

      const dueDateChanged =
        Object.prototype.hasOwnProperty.call(req.body, "dueDate") &&
        (task.dueDate || "") !== oldDueDate;

      const statusChanged =
        Object.prototype.hasOwnProperty.call(req.body, "status") &&
        task.status !== oldStatus;

      if (dueDateChanged || statusChanged) {
        const updateMsg = dueDateChanged && statusChanged
          ? `Manager updated "${task.title}" status to ${STATUS_LABEL[task.status] || task.status} and due date to ${task.dueDate || "none"}.`
          : dueDateChanged
            ? `Due date for "${task.title}" was updated to ${task.dueDate || "none"}.`
            : `Manager moved "${task.title}" to ${STATUS_LABEL[task.status] || task.status}.`;

        if (newAssigneeId && newAssigneeId === oldAssigneeId && finalAssignee) {
          await sendNotification(io, finalAssignee, {
            title: dueDateChanged ? "Task due date updated" : "Task status updated",
            message: updateMsg,
            type: statusChanged ? "task_status" : "task_updated",
            relatedTask: task._id,
          });
        } else if (newGroupId && newGroupId === oldGroupId) {
          await notifyGroupMembers(io, newGroupId, {
            title: dueDateChanged ? "Team task due date updated" : "Team task status updated",
            message: updateMsg,
            type: statusChanged ? "task_status" : "task_updated",
            relatedTask: task._id,
          });
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

/* =====================================================
   UPDATE TASK STATUS
===================================================== */

// PATCH /api/tasks/:id/status
exports.updateTaskStatus = async (req, res, next) => {
  try {
    const status = req.body.status;

    if (!MOVABLE.includes(status)) {
      return res.status(400).json({
        message:
          "Use Submit for Approval / Approve to complete a task.",
      });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        message: "Task not found.",
      });
    }

    const manager = isManager(req.user);

    if (!manager) {
      const allowed = await canWorkOnTask(
        task,
        getUserId(req.user)
      );

      if (!allowed) {
        return res.status(403).json({
          message:
            "You can only update your own tasks or shared team tasks.",
        });
      }

      if (
        task.status !== "todo" ||
        status !== "inprogress"
      ) {
        return res.status(400).json({
          message:
            "You can only start a To-Do task. Submit completed work for approval.",
        });
      }
    }

    if (task.status === status) {
      return res.json({
        task: serializeTask(task),
      });
    }

    task.status = status;
    task.completedAt = null;

    await task.save();

    logger.info("Task status changed", {
      type: "audit",
      action: "task_status",
      taskId: String(task._id),
      status,
      by: req.user.employeeId,
    });

    const io = getIo(req);

    const assignee = task.assignedTo
      ? await loadPerson(task.assignedTo)
      : null;

    emitTask(io, "task:updated", task, assignee);

    res.json({
      task: serializeTask(task),
    });

    safely(async () => {
      if (!manager && status === "inprogress") {
        await createTeamActivity(
          task,
          getUserId(req.user),
          "task_started",
          `${req.user.name} started working on "${task.title}".`
        );

        if (task.assignedGroup) {
          await notifyGroupMembers(io, task.assignedGroup, {
            title: "Team member started a task",
            message: `${req.user.name} started working on "${task.title}".`,
            type: "task_status",
            relatedTask: task._id,
          });
        }

        const managers = await loadManagers();

        await notifyAllManagers(io, managers, {
          title: "Task started",
          message: `${req.user.name} moved "${task.title}" to ${STATUS_LABEL[status]}`,
          type: "task_status",
          relatedTask: task._id,
        });
      } else if (manager && assignee) {
        await sendNotification(io, assignee, {
          title: "Task updated by manager",
          message: `Manager moved "${task.title}" to ${STATUS_LABEL[status]}`,
          type: "task_status",
          relatedTask: task._id,
        });
      }
    });
  } catch (error) {
    next(error);
  }
};

/* =====================================================
   DELETE TASK
===================================================== */

// DELETE /api/tasks/:id
exports.deleteTask = async (req, res, next) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        message: "Manager access required.",
      });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        message: "Task not found.",
      });
    }

    const assignee = task.assignedTo
      ? await loadPerson(task.assignedTo)
      : null;

    const id = String(task._id);
    const taskTitle = task.title;

    await task.deleteOne();

    logger.info("Task deleted", {
      type: "audit",
      action: "task_delete",
      taskId: id,
      title: taskTitle,
      by: req.user.employeeId,
    });

    const io = getIo(req);

    io?.to("team").emit("task:deleted", { id });
    io?.to("managers").emit("task:deleted", { id });

    if (task.assignedGroup) {
      io?.to(`group:${String(task.assignedGroup)}`).emit(
        "task:deleted",
        { id }
      );
    }

    res.json({
      message: "Task deleted.",
    });

    if (assignee) {
      safely(() =>
        sendNotification(io, assignee, {
          title: "Task removed",
          message: `${req.user.name} removed "${taskTitle}"`,
          type: "task_deleted",
        })
      );
    }
  } catch (error) {
    next(error);
  }
};

/* =====================================================
   MANAGER APPROVES TASK
===================================================== */

// POST /api/tasks/:id/approve
exports.approveTask = async (req, res, next) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        message: "Manager access required.",
      });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        message: "Task not found.",
      });
    }

    if (task.status !== "pending_approval") {
      return res.status(409).json({
        message: "This task is not waiting for approval.",
      });
    }

    task.status = "done";
    task.completedAt = new Date();
    task.correctionMessage = "";

    await task.save();

    const io = getIo(req);

    const assignee = task.assignedTo
      ? await loadPerson(task.assignedTo)
      : null;

    emitTask(io, "task:updated", task, assignee);

    logger.info("Task approved", {
      type: "audit",
      action: "task_approve",
      taskId: String(task._id),
      by: req.user.employeeId,
    });

    res.json({
      message: "Task approved.",
      task: serializeTask(task),
    });

    safely(async () => {
      const completedBy =
        task.submittedBy ||
        task.assignedTo ||
        getUserId(req.user);

      await createTeamActivity(
        task,
        completedBy,
        "task_completed",
        `"${task.title}" was approved and completed.`
      );

      if (task.assignedGroup) {
        await notifyGroupMembers(io, task.assignedGroup, {
          title: "Team task completed",
          message: `"${task.title}" has been approved and completed.`,
          type: "task_completed",
          relatedTask: task._id,
        });
      }

      if (assignee) {
        await sendNotification(io, assignee, {
          title: "Task approved",
          message: `${req.user.name} approved "${task.title}". Great work!`,
          type: "task_approved",
          relatedTask: task._id,
        });
      }
    });
  } catch (error) {
    next(error);
  }
};

/* =====================================================
   MANAGER REQUESTS CORRECTION
===================================================== */

// POST /api/tasks/:id/revision
exports.requestRevision = async (req, res, next) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        message: "Manager access required.",
      });
    }

    const message = String(req.body.message || "").trim();

    if (!message) {
      return res.status(400).json({
        message: "Enter the correction instructions.",
      });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        message: "Task not found.",
      });
    }

    if (task.status !== "pending_approval") {
      return res.status(409).json({
        message: "This task is not waiting for approval.",
      });
    }

    task.status = "revision_requested";
    task.correctionMessage = message;

    await task.save();

    const io = getIo(req);

    const assignee = task.assignedTo
      ? await loadPerson(task.assignedTo)
      : null;

    emitTask(io, "task:updated", task, assignee);

    logger.info("Correction requested", {
      type: "audit",
      action: "task_revision",
      taskId: String(task._id),
      by: req.user.employeeId,
    });

    res.json({
      message: "Correction request sent.",
      task: serializeTask(task),
    });

    safely(async () => {
      if (task.assignedGroup) {
        await notifyGroupMembers(io, task.assignedGroup, {
          title: "Team task correction requested",
          message: `A correction was requested for "${task.title}": ${message}`,
          type: "task_revision",
          relatedTask: task._id,
        });
      }

      if (assignee) {
        await sendNotification(io, assignee, {
          title: "Correction requested",
          message: `${req.user.name} asked for a correction on "${task.title}": ${message}`,
          type: "task_revision",
          relatedTask: task._id,
        });
      }
    });
  } catch (error) {
    next(error);
  }
};

/* =====================================================
   SUBTASK
===================================================== */

// PATCH /api/tasks/:id/subtasks/:subId
exports.toggleSubtask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        message: "Task not found.",
      });
    }

    if (!isManager(req.user)) {
      const allowed = await canWorkOnTask(
        task,
        getUserId(req.user)
      );

      if (!allowed) {
        return res.status(403).json({
          message:
            "You can only update your own tasks or shared team tasks.",
        });
      }
    }

    const subtask = task.subtasks.id(req.params.subId);

    if (!subtask) {
      return res.status(404).json({
        message: "Subtask not found.",
      });
    }

    subtask.done = !subtask.done;

    await task.save();

    const assignee = task.assignedTo
      ? await loadPerson(task.assignedTo)
      : null;

    emitTask(getIo(req), "task:updated", task, assignee);

    res.json({
      task: serializeTask(task),
    });

    safely(() =>
      createTeamActivity(
        task,
        getUserId(req.user),
        "project_updated",
        `${req.user.name} ${
          subtask.done ? "completed" : "reopened"
        } the subtask "${subtask.text}" in "${task.title}".`
      )
    );
  } catch (error) {
    next(error);
  }
};

/* =====================================================
   EMPLOYEE CLAIMS OPEN TASK
===================================================== */

// PATCH /api/tasks/:id/claim
exports.claimTask = async (req, res, next) => {
  try {
    if (isManager(req.user)) {
      return res.status(403).json({
        message: "Only employees can take open tasks.",
      });
    }

    const task = await Task.findOneAndUpdate(
      {
        _id: req.params.id,
        assignedTo: null,
        assignedGroup: null,
        status: "todo",
      },
      {
        assignedTo: getUserId(req.user),
      },
      {
        new: true,
      }
    );

    if (!task) {
      const exists = await Task.exists({
        _id: req.params.id,
      });

      return res.status(exists ? 409 : 404).json({
        message: exists
          ? "This task was already taken or belongs to a team."
          : "Task not found.",
      });
    }

    logger.info("Task claimed", {
      type: "audit",
      action: "task_claim",
      taskId: String(task._id),
      by: req.user.employeeId,
    });

    const io = getIo(req);

    emitTask(io, "task:updated", task, req.user);
    emitTaken(io, task);

    res.json({
      task: serializeTask(task),
    });

    safely(async () => {
      const managers = await loadManagers();

      await notifyAllManagers(io, managers, {
        title: "Open task taken",
        message: `${req.user.name} took the open task "${task.title}"`,
        type: "task_claimed",
        relatedTask: task._id,
      });
    });
  } catch (error) {
    next(error);
  }
};

/* =====================================================
   EMPLOYEE SUBMITS TASK FOR APPROVAL
===================================================== */

// POST /api/tasks/:id/submit
exports.submitTask = async (req, res, next) => {
  try {
    if (isManager(req.user)) {
      return res.status(403).json({
        message: "Only employees can submit their work.",
      });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({
        message: "Task not found.",
      });
    }

    const allowed = await canWorkOnTask(
      task,
      getUserId(req.user)
    );

    if (!allowed) {
      return res.status(403).json({
        message:
          "You can only submit your own task or a shared team task.",
      });
    }

    if (
      !["inprogress", "revision_requested"].includes(task.status)
    ) {
      return res.status(400).json({
        message:
          "This task cannot be submitted in its current status.",
      });
    }

    const wasCorrection = task.status === "revision_requested";

    task.status = "pending_approval";
    task.submittedAt = new Date();
    task.submittedBy = getUserId(req.user);
    task.correctionMessage = "";

    await task.save();

    logger.info(
      wasCorrection ? "Correction submitted" : "Task submitted",
      {
        type: "audit",
        action: "task_submit",
        taskId: String(task._id),
        by: req.user.employeeId,
      }
    );

    const io = getIo(req);

    emitTask(io, "task:updated", task, req.user);

    res.json({
      message: "Task submitted for manager approval.",
      task: serializeTask(task),
    });

    safely(async () => {
      await createTeamActivity(
        task,
        getUserId(req.user),
        "task_submitted",
        `${req.user.name} ${
          wasCorrection ? "resubmitted" : "submitted"
        } "${task.title}" for approval.`
      );

      if (task.assignedGroup) {
        await notifyGroupMembers(io, task.assignedGroup, {
          title: "Team task submitted",
          message: `${req.user.name} submitted "${task.title}" for approval.`,
          type: "task_submitted",
          relatedTask: task._id,
        });
      }

      const managers = await loadManagers();

      await notifyAllManagers(io, managers, {
        title: wasCorrection
          ? "Correction submitted"
          : "Task submitted",
        message: wasCorrection
          ? `${req.user.name} resubmitted "${task.title}" after correction`
          : `${req.user.name} submitted "${task.title}" for your approval`,
        type: "task_submitted",
        relatedTask: task._id,
      });
    });
  } catch (error) {
    next(error);
  }
};

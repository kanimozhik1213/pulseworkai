const Task = require("../models/Task");
const Employee = require("../models/Employee");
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
const PRIORITIES = ["Low", "Medium", "High"];
const PERSON_FIELDS = "name employeeId accountRole";

const isManager = (user) => user?.accountRole === "manager";
const sameId = (a, b) => String(a || "") === String(b || "");
const getIo = (req) => req.app.get("io");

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
    assignedTo: t.assignedTo ? String(t.assignedTo._id || t.assignedTo) : null,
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
    .map((s) => ({ text: String(s?.text || "").trim() }))
    .filter((s) => s.text);

// Runs in the background: the API response never waits for notifications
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
  Employee.findOne({ _id: id, accountRole: "employee" })
    .select(PERSON_FIELDS)
    .lean();

const loadPerson = (id) => Employee.findById(id).select(PERSON_FIELDS).lean();

const loadManagers = () =>
  Employee.find({ accountRole: "manager" }).select(PERSON_FIELDS).lean();

// Managers always get it. Assigned task -> that employee. Open task -> everyone.
const emitTask = (io, event, task, assignee) => {
  if (!io) return;

  let target = io.to("managers");
  target = assignee
    ? target.to(`employee:${assignee.employeeId}`)
    : target.to("team");

  target.emit(event, serializeTask(task));
};

const emitTaken = (io, task) => {
  if (!io || !task.assignedTo) return;

  io.to("team").emit("task:taken", {
    id: String(task._id),
    assigneeId: String(task.assignedTo),
  });
};

/* ---------------- READ ---------------- */

exports.getTasks = async (req, res, next) => {
  try {
    const filter = isManager(req.user)
      ? {}
      : {
          $or: [
            { assignedTo: req.user._id },
            { assignedTo: null, status: "todo" },
          ],
        };

    const tasks = await Task.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ tasks: tasks.map(serializeTask) });
  } catch (error) {
    next(error);
  }
};

exports.getTaskById = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: "Task not found." });
    }

    const allowed =
      isManager(req.user) ||
      sameId(task.assignedTo, req.user._id) ||
      (!task.assignedTo && task.status === "todo");

    if (!allowed) {
      return res.status(403).json({ message: "Access denied." });
    }

    res.json({ task: serializeTask(task) });
  } catch (error) {
    next(error);
  }
};

/* ---------------- MANAGER ---------------- */

exports.createTask = async (req, res, next) => {
  try {
    const title = String(req.body.title || "").trim();

    if (title.length < 3) {
      return res
        .status(400)
        .json({ message: "Task title must contain at least 3 characters." });
    }

    let assignee = null;

    if (req.body.assignedTo) {
      assignee = await findEmployee(req.body.assignedTo);

      if (!assignee) {
        return res.status(400).json({ message: "Selected employee not found." });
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
      createdBy: req.user._id,
    });

    const io = getIo(req);

    // 1) live card update first
    emitTask(io, "task:created", task, assignee);

    logger.info("Task created", {
      type: "audit",
      action: "task_create",
      taskId: String(task._id),
      title: task.title,
      assignedTo: assignee ? assignee.employeeId : "open",
      by: req.user.employeeId,
    });

    // 2) respond immediately
    res.status(201).json({ message: "Task created.", task: serializeTask(task) });

    // 3) notifications in the background
    safely(async () => {
      if (assignee) {
        await sendNotification(io, assignee, {
          title: "New task assigned",
          message: `${req.user.name} assigned you "${task.title}"`,
          type: "task_assigned",
          relatedTask: task._id,
        });
      } else {
        const employees = await Employee.find({ accountRole: "employee" })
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

exports.updateTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: "Task not found." });
    }

    const previousAssignee = task.assignedTo ? String(task.assignedTo) : null;
    const previousPerson = previousAssignee
      ? await loadPerson(previousAssignee)
      : null;

    const { title, description, priority, dueDate, tags, assignedTo } = req.body;

    if (title !== undefined) {
      const value = String(title).trim();

      if (value.length < 3) {
        return res
          .status(400)
          .json({ message: "Task title must contain at least 3 characters." });
      }

      task.title = value;
    }

    if (description !== undefined) task.description = String(description).trim();
    if (priority !== undefined && PRIORITIES.includes(priority)) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = String(dueDate);
    if (tags !== undefined) task.tags = cleanTags(tags);

    let assignee = null;

    if (assignedTo !== undefined) {
      if (assignedTo) {
        assignee = await findEmployee(assignedTo);

        if (!assignee) {
          return res.status(400).json({ message: "Selected employee not found." });
        }

        task.assignedTo = assignee._id;
      } else {
        task.assignedTo = null;
      }
    }

    await task.save();

    const io = getIo(req);
    const current = task.assignedTo
      ? assignee || (await loadPerson(task.assignedTo))
      : null;

    const nextAssignee = task.assignedTo ? String(task.assignedTo) : null;
    const reassigned = previousAssignee !== nextAssignee;

    if (reassigned && previousPerson) {
      io?.to(`employee:${previousPerson.employeeId}`).emit("task:deleted", {
        id: String(task._id),
      });
    }

    emitTask(io, "task:updated", task, current);

    logger.info("Task updated", {
      type: "audit",
      action: "task_update",
      taskId: String(task._id),
      reassigned,
      by: req.user.employeeId,
    });

    res.json({ message: "Task updated.", task: serializeTask(task) });

    if (reassigned && current) {
      emitTaken(io, task);

      safely(() =>
        sendNotification(io, current, {
          title: "Task assigned to you",
          message: `${req.user.name} assigned you "${task.title}"`,
          type: "task_assigned",
          relatedTask: task._id,
        })
      );
    }
  } catch (error) {
    next(error);
  }
};

exports.deleteTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: "Task not found." });
    }

    const assignee = task.assignedTo ? await loadPerson(task.assignedTo) : null;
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

    res.json({ message: "Task deleted." });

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

exports.approveTask = async (req, res, next) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({ message: "Manager access required." });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: "Task not found." });
    }

    if (task.status !== "pending_approval") {
      return res
        .status(409)
        .json({ message: "This task is not waiting for approval." });
    }

    task.status = "done";
    task.completedAt = new Date();
    task.correctionMessage = "";
    await task.save();

    const io = getIo(req);
    const assignee = task.assignedTo ? await loadPerson(task.assignedTo) : null;

    emitTask(io, "task:updated", task, assignee);

    logger.info("Task approved", {
      type: "audit",
      action: "task_approve",
      taskId: String(task._id),
      by: req.user.employeeId,
    });

    res.json({ message: "Task approved.", task: serializeTask(task) });

    if (assignee) {
      safely(() =>
        sendNotification(io, assignee, {
          title: "Task approved",
          message: `${req.user.name} approved "${task.title}". Great work!`,
          type: "task_approved",
          relatedTask: task._id,
        })
      );
    }
  } catch (error) {
    next(error);
  }
};

exports.requestRevision = async (req, res, next) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({ message: "Manager access required." });
    }

    const message = String(req.body.message || "").trim();

    if (!message) {
      return res
        .status(400)
        .json({ message: "Enter the correction instructions." });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: "Task not found." });
    }

    if (task.status !== "pending_approval") {
      return res
        .status(409)
        .json({ message: "This task is not waiting for approval." });
    }

    task.status = "revision_requested";
    task.correctionMessage = message;
    await task.save();

    const io = getIo(req);
    const assignee = task.assignedTo ? await loadPerson(task.assignedTo) : null;

    emitTask(io, "task:updated", task, assignee);

    logger.info("Correction requested", {
      type: "audit",
      action: "task_revision",
      taskId: String(task._id),
      by: req.user.employeeId,
    });

    res.json({ message: "Correction request sent.", task: serializeTask(task) });

    if (assignee) {
      safely(() =>
        sendNotification(io, assignee, {
          title: "Correction requested",
          message: `${req.user.name} asked for a correction on "${task.title}": ${message}`,
          type: "task_revision",
          relatedTask: task._id,
        })
      );
    }
  } catch (error) {
    next(error);
  }
};

/* ---------------- MANAGER + OWN EMPLOYEE ---------------- */

exports.updateTaskStatus = async (req, res, next) => {
  try {
    const status = req.body.status;

    if (!MOVABLE.includes(status)) {
      return res.status(400).json({
        message: "Use Submit for Approval / Approve to complete a task.",
      });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: "Task not found." });
    }

    const manager = isManager(req.user);

    if (!manager) {
      if (!sameId(task.assignedTo, req.user._id)) {
        return res
          .status(403)
          .json({ message: "You can only update your own tasks." });
      }

      if (!(task.status === "todo" && status === "inprogress")) {
        return res
          .status(400)
          .json({ message: "You can only start a To-Do task." });
      }
    }

    if (task.status === status) {
      return res.json({ task: serializeTask(task) });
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
    const assignee = task.assignedTo ? await loadPerson(task.assignedTo) : null;

    emitTask(io, "task:updated", task, assignee);

    res.json({ task: serializeTask(task) });

    safely(async () => {
      if (!manager) {
        const managers = await loadManagers();

        await notifyAllManagers(io, managers, {
          title: "Task started",
          message: `${req.user.name} moved "${task.title}" to ${STATUS_LABEL[status]}`,
          type: "task_status",
          relatedTask: task._id,
        });
      } else if (assignee) {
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

exports.toggleSubtask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: "Task not found." });
    }

    if (!isManager(req.user) && !sameId(task.assignedTo, req.user._id)) {
      return res
        .status(403)
        .json({ message: "You can only update your own tasks." });
    }

    const subtask = task.subtasks.id(req.params.subId);

    if (!subtask) {
      return res.status(404).json({ message: "Subtask not found." });
    }

    subtask.done = !subtask.done;
    await task.save();

    const assignee = task.assignedTo ? await loadPerson(task.assignedTo) : null;
    emitTask(getIo(req), "task:updated", task, assignee);

    res.json({ task: serializeTask(task) });
  } catch (error) {
    next(error);
  }
};

/* ---------------- EMPLOYEE ---------------- */

exports.claimTask = async (req, res, next) => {
  try {
    if (isManager(req.user)) {
      return res
        .status(403)
        .json({ message: "Only employees can take open tasks." });
    }

    // atomic: if two employees click together, only one wins
    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, assignedTo: null, status: "todo" },
      { assignedTo: req.user._id },
      { new: true }
    );

    if (!task) {
      logger.warn("Task claim failed (already taken or missing)", {
        type: "audit",
        action: "task_claim_failed",
        taskId: req.params.id,
        by: req.user.employeeId,
      });

      const exists = await Task.exists({ _id: req.params.id });

      return res.status(exists ? 409 : 404).json({
        message: exists
          ? "This task was already taken by someone else."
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

    res.json({ task: serializeTask(task) });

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

exports.submitTask = async (req, res, next) => {
  try {
    if (isManager(req.user)) {
      return res
        .status(403)
        .json({ message: "Only employees can submit their work." });
    }

    const task = await Task.findById(req.params.id);

    if (!task) {
      return res.status(404).json({ message: "Task not found." });
    }

    if (!sameId(task.assignedTo, req.user._id)) {
      return res
        .status(403)
        .json({ message: "You can only submit your own task." });
    }

    if (!["inprogress", "revision_requested"].includes(task.status)) {
      return res.status(400).json({
        message: "This task cannot be submitted in its current status.",
      });
    }

    const wasCorrection = task.status === "revision_requested";

    task.status = "pending_approval";
    task.submittedAt = new Date();
    task.correctionMessage = "";
    await task.save();

    logger.info(wasCorrection ? "Correction submitted" : "Task submitted", {
      type: "audit",
      action: "task_submit",
      taskId: String(task._id),
      by: req.user.employeeId,
    });

    const io = getIo(req);

    emitTask(io, "task:updated", task, req.user);

    res.json({ task: serializeTask(task) });

    safely(async () => {
      const managers = await loadManagers();

      await notifyAllManagers(io, managers, {
        title: wasCorrection ? "Correction submitted" : "Task submitted",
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
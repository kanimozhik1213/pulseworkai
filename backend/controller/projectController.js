
const mongoose = require("mongoose");
const Project = require("../models/Project");
const Employee = require("../models/Employee");
const TaskGroup = require("../models/TaskGroup");
const logger = require("../config/logger");
const { notifyAllEmployees } = require("../utils/sendNotification");

const STATUSES = ["planning", "inprogress", "review", "completed"];
const MEMBER_MOVABLE = ["inprogress", "review"];

const STATUS_LABEL = {
  planning: "Planning",
  inprogress: "In Progress",
  review: "In Review",
  completed: "Completed",
};

const TASK_STATUSES = ["todo", "inprogress", "review", "done"];
const TASK_PRIORITIES = ["low", "medium", "high"];

const PERSON_FIELDS = "name employeeId role accountRole profileImage";

const isManager = (user) =>
  String(user?.accountRole || "").toLowerCase() === "manager";
const sameId = (a, b) => String(a || "") === String(b || "");
const getIo = (req) => req.app.get("io");

/* ---------------- HELPERS ---------------- */

const safely = (job) => {
  Promise.resolve()
    .then(job)
    .catch((error) =>
      logger.error("Project realtime/notification error", {
        message: error.message,
        stack: error.stack,
      })
    );
};

const serializeMember = (m) =>
  m && m.name !== undefined
    ? {
        id: String(m._id),
        name: m.name,
        employeeId: m.employeeId,
        role: m.role,
        profileImage: {
          url: m.profileImage?.url || "",
          publicId: m.profileImage?.publicId || "",
        },
      }
    : { id: String(m?._id || m) };

const serializeProject = (project) => {
  const p = project.toObject ? project.toObject() : project;

  const milestones = (p.milestones || []).map((m) => ({
    id: String(m._id),
    text: m.text,
    done: !!m.done,
    doneBy: m.doneBy ? String(m.doneBy._id || m.doneBy) : null,
    doneAt: m.doneAt || null,
  }));

  const teamTasks = (p.teamTasks || []).map((task) => ({
    id: String(task._id),
    title: task.title,
    description: task.description || "",
    priority: task.priority,
    status: task.status,
    assignedTo: (task.assignedTo || []).map((person) =>
      person && person._id
        ? {
            id: String(person._id),
            name: person.name,
            employeeId: person.employeeId,
          }
        : { id: String(person) }
    ),
    dueDate: task.dueDate || "",
    createdBy: task.createdBy
      ? String(task.createdBy._id || task.createdBy)
      : null,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  }));

  const milestoneDoneCount = milestones.filter((m) => m.done).length;
  const taskDoneCount = teamTasks.filter(
    (task) => task.status === "done"
  ).length;

  const progress = teamTasks.length
    ? Math.round((taskDoneCount / teamTasks.length) * 100)
    : milestones.length
      ? Math.round((milestoneDoneCount / milestones.length) * 100)
      : 0;

  return {
    id: String(p._id),

    taskGroupId: p.taskGroupId
      ? String(p.taskGroupId._id || p.taskGroupId)
      : null,

    name: p.name,
    description: p.description || "",
    type: p.type,
    status: p.status,
    dueDate: p.dueDate || "",
    completedAt: p.completedAt || null,
    members: (p.members || []).map(serializeMember),
    milestones,
    teamTasks,
    progress,

    activity: (p.activity || [])
      .slice()
      .reverse()
      .slice(0, 50)
      .map((a) => ({
        text: a.text,
        by: a.by,
        at: a.at,
      })),

    createdBy: p.createdBy
      ? String(p.createdBy._id || p.createdBy)
      : null,

    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
};

const uniqueIds = (list) => [
  ...new Set(
    (Array.isArray(list) ? list : [])
      .map((id) => String(id?._id || id || ""))
      .filter(Boolean)
  ),
];

const cleanMilestones = (list) =>
  (Array.isArray(list) ? list : [])
    .map((m) =>
      String(typeof m === "string" ? m : m?.text || "").trim()
    )
    .filter(Boolean)
    .map((text) => ({ text }));

const validateMemberRules = (type, ids) => {
  if (!ids.every((id) => mongoose.isValidObjectId(id))) {
    return "Invalid employee selected.";
  }

  if (type === "individual" && ids.length !== 1) {
    return "Select exactly 1 employee for an individual project.";
  }

  if (type === "group" && ids.length < 2) {
    return "Select at least 2 members for a group project.";
  }

  return null;
};

const fetchEmployees = async (ids) => {
  const employees = await Employee.find({
    _id: { $in: ids },
    accountRole: "employee",
    approvalStatus: { $nin: ["pending", "rejected"] },
  })
    .select(PERSON_FIELDS)
    .lean();

  return employees.length === ids.length ? employees : null;
};

const loadProject = (id) =>
  Project.findById(id)
    .populate("members", PERSON_FIELDS)
    .populate("teamTasks.assignedTo", PERSON_FIELDS);

const loadManagers = () =>
  Employee.find({ accountRole: "manager" })
    .select(PERSON_FIELDS)
    .lean();

const isMember = (project, user) =>
  project.members.some((m) => sameId(m._id || m, user._id));

const canAccess = (project, user) =>
  isManager(user) || isMember(project, user);

const canManageProject = (project, user) =>
  isManager(user) || sameId(project.createdBy, user._id);

const addActivity = (project, text, by) => {
  project.activity.push({ text, by });

  if (project.activity.length > 100) {
    project.activity.splice(0, project.activity.length - 100);
  }
};

const memberRooms = (members) =>
  members.map((m) => `employee:${m.employeeId}`);

const emitProject = (io, event, project) => {
  if (!io) return;

  io.to(["managers", ...memberRooms(project.members)]).emit(
    event,
    serializeProject(project)
  );
};

const recipientsFor = async (project, actor) => {
  const managers = await loadManagers();
  const map = new Map();

  [...project.members, ...managers].forEach((person) => {
    if (!sameId(person._id, actor._id)) {
      map.set(String(person._id), person);
    }
  });

  return [...map.values()];
};

const notifyProject = (io, project, actor, data) =>
  safely(async () => {
    const recipients = await recipientsFor(project, actor);
    await notifyAllEmployees(io, recipients, data);
  });

/* ---------------- READ ---------------- */

exports.getProjectEmployees = async (req, res, next) => {
  try {
    const employees = await Employee.find({
      accountRole: "employee",
      approvalStatus: { $nin: ["pending", "rejected"] },
    })
      .select(PERSON_FIELDS)
      .sort({ name: 1 })
      .lean();

    res.json({ employees });
  } catch (error) {
    next(error);
  }
};

exports.getProjects = async (req, res, next) => {
  try {
    const filter = isManager(req.user)
      ? {}
      : { members: req.user._id };

    const projects = await Project.find(filter)
      .sort({ updatedAt: -1 })
      .populate("members", PERSON_FIELDS)
      .populate("teamTasks.assignedTo", PERSON_FIELDS)
      .lean();

    res.json({
      projects: projects.map(serializeProject),
    });
  } catch (error) {
    next(error);
  }
};

/* ---------------- GET ONE PROJECT ---------------- */

exports.getProjectById = async (req, res, next) => {
  try {
    const projectId = String(req.params.id || "").trim();

    if (!mongoose.isValidObjectId(projectId)) {
      return res.status(400).json({
        message: "Invalid project ID.",
      });
    }

    const project = await loadProject(projectId);

    if (!project) {
      return res.status(404).json({
        message: "Project not found in the database.",
      });
    }

    if (!req.user) {
      return res.status(401).json({
        message: "Please log in to access this project.",
      });
    }

    if (!canAccess(project, req.user)) {
      return res.status(403).json({
        message: "You do not have permission to access this project.",
      });
    }

    return res.status(200).json({
      success: true,
      project: serializeProject(project),
    });
  } catch (error) {
    logger.error("Get project by ID failed", {
      projectId: req.params.id,
      message: error.message,
      stack: error.stack,
    });

    next(error);
  }
};

/* ---------------- CREATE PROJECT ---------------- */

exports.createProject = async (req, res, next) => {
  try {
    console.log("========== GROUP PROJECT DEBUG ==========");
    console.log("Request type:", req.body.type);
    console.log("Received taskGroupId:", req.body.taskGroupId);
    console.log("Received memberIds:", req.body.memberIds);

    const name = String(req.body.name || "").trim();

    if (name.length < 3) {
      return res.status(400).json({
        message: "Project name must contain at least 3 characters.",
      });
    }

    const type = req.body.type === "group" ? "group" : "individual";
    const taskGroupId = String(req.body.taskGroupId || "").trim();

    let verifiedTaskGroupId = null;

    let ids = uniqueIds(req.body.memberIds);

    if (!isManager(req.user)) {
      ids = uniqueIds([...ids, String(req.user._id)]);
    }

    // Verify and retain the TaskGroup ObjectId.
    if (type === "group") {
      if (!taskGroupId) {
        return res.status(400).json({
          message: "Task group ID is required for a group project.",
        });
      }

      if (!mongoose.isValidObjectId(taskGroupId)) {
        return res.status(400).json({
          message: "Invalid task group ID.",
        });
      }

      const taskGroup = await TaskGroup.findById(taskGroupId)
        .select("_id name members")
        .lean();

      if (!taskGroup) {
        return res.status(404).json({
          message: "The selected task group was not found.",
        });
      }

      verifiedTaskGroupId = taskGroup._id;

      const groupMemberIds = uniqueIds(taskGroup.members);
      if (ids.length === 0) {
        ids = groupMemberIds;
      } else if (
        groupMemberIds.length > 0 &&
        !ids.every((id) => groupMemberIds.includes(id))
      ) {
        return res.status(400).json({
          message: "Project members must belong to the selected task group.",
        });
      }

      const duplicateProject = await Project.findOne({
        type: "group",
        taskGroupId: verifiedTaskGroupId,
        name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
      }).select("_id");

      if (duplicateProject) {
        return res.status(409).json({
          message: "A group project with this name already exists for the selected task group.",
        });
      }

      console.log("Verified TaskGroup:", taskGroup.name);
      console.log("Verified TaskGroup ID:", String(verifiedTaskGroupId));
    }

    const rule = validateMemberRules(type, ids);

    if (rule) {
      return res.status(400).json({ message: rule });
    }

    if (type === "individual" && taskGroupId) {
      return res.status(400).json({
        message: "Individual projects cannot be linked to a task group.",
      });
    }

    const employees = await fetchEmployees(ids);

    if (!employees) {
      return res.status(400).json({
        message: "One or more selected employees were not found.",
      });
    }

    const project = await Project.create({
      name,
      description: String(req.body.description || "").trim(),
      type,

      // Save the verified TaskGroup ObjectId.
      taskGroupId: verifiedTaskGroupId,

      dueDate: String(req.body.dueDate || ""),
      members: employees.map((employee) => employee._id),
      milestones: cleanMilestones(req.body.milestones),

      activity: [
        {
          text: `Project created by ${req.user.name}`,
          by: req.user.name,
        },
      ],

      createdBy: req.user._id,
    });

    console.log("Created Project ID:", String(project._id));
    console.log(
      "Saved taskGroupId:",
      project.taskGroupId ? String(project.taskGroupId) : null
    );

    // Read the saved document back from MongoDB.
    const savedProject = await Project.findById(project._id).lean();

    console.log(
      "MongoDB taskGroupId:",
      savedProject?.taskGroupId
        ? String(savedProject.taskGroupId)
        : null
    );

    if (
      type === "group" &&
      !savedProject?.taskGroupId
    ) {
      throw new Error(
        "TaskGroup ID was not saved in the Project document. Check the Project schema."
      );
    }

    await project.populate("members", PERSON_FIELDS);
    await project.populate("teamTasks.assignedTo", PERSON_FIELDS);

    const io = getIo(req);

    emitProject(io, "project:created", project);

    logger.info("Project created", {
      type: "audit",
      action: "project_create",
      projectId: String(project._id),
      taskGroupId: project.taskGroupId
        ? String(project.taskGroupId)
        : null,
      name: project.name,
      projectType: type,
      members: employees.map((e) => e.employeeId),
      by: req.user.employeeId,
    });

    res.status(201).json({
      message: "Project created.",
      project: serializeProject(project),
    });

    safely(() =>
      notifyAllEmployees(io, employees, {
        title:
          type === "group"
            ? "Added to a group project"
            : "New project assigned",

        message:
          type === "group"
            ? `${req.user.name} added you to "${project.name}"`
            : `${req.user.name} assigned you the project "${project.name}"`,

        type: "project_assigned",
      })
    );
  } catch (error) {
    logger.error("Create project failed", {
      message: error.message,
      stack: error.stack,
      taskGroupId: req.body?.taskGroupId,
    });

    next(error);
  }
};

/* ---------------- UPDATE PROJECT ---------------- */

exports.updateProject = async (req, res, next) => {
  try {
    const project = await loadProject(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: "Project not found.",
      });
    }

    if (!canManageProject(project, req.user)) {
      return res.status(403).json({
        message: "You cannot edit this project.",
      });
    }

    const { name, description, dueDate, memberIds, taskGroupId } = req.body;

    if (
      project.type === "group" &&
      taskGroupId !== undefined &&
      String(taskGroupId || "").trim() !== String(project.taskGroupId || "")
    ) {
      const nextGroupId = String(taskGroupId || "").trim();
      if (!nextGroupId || !mongoose.isValidObjectId(nextGroupId)) {
        return res.status(400).json({
          message: "A valid TaskGroup ID is required for a group project.",
        });
      }
      const existingGroup = await TaskGroup.findById(nextGroupId).select("_id").lean();
      if (!existingGroup) {
        return res.status(404).json({
          message: "The selected task group was not found.",
        });
      }
      project.taskGroupId = existingGroup._id;
    }

    if (name !== undefined) {
      const value = String(name).trim();

      if (value.length < 3) {
        return res.status(400).json({
          message: "Project name must contain at least 3 characters.",
        });
      }

      project.name = value;
    }

    if (description !== undefined) {
      project.description = String(description).trim();
    }

    if (dueDate !== undefined) {
      project.dueDate = String(dueDate);
    }

    const previousMembers = project.members.map((m) => ({
      _id: m._id,
      employeeId: m.employeeId,
      name: m.name,
    }));

    let added = [];
    let removed = [];

    if (memberIds !== undefined) {
      let ids = uniqueIds(memberIds);

      if (!isManager(req.user)) {
        ids = uniqueIds([...ids, String(project.createdBy)]);
      }

      if (
        project.type === "group" &&
        project.taskGroupId
      ) {
        const linkedGroup = await TaskGroup.findById(project.taskGroupId)
          .select("members")
          .lean();
        const allowedMemberIds = uniqueIds(linkedGroup?.members || []);
        if (
          allowedMemberIds.length > 0 &&
          !ids.every((id) => allowedMemberIds.includes(id))
        ) {
          return res.status(400).json({
            message: "Project members must belong to the linked task group.",
          });
        }
      }

      const rule = validateMemberRules(project.type, ids);

      if (rule) {
        return res.status(400).json({ message: rule });
      }

      const employees = await fetchEmployees(ids);

      if (!employees) {
        return res.status(400).json({
          message: "One or more selected employees were not found.",
        });
      }

      const oldIds = previousMembers.map((m) => String(m._id));

      added = employees.filter(
        (e) => !oldIds.includes(String(e._id))
      );

      removed = previousMembers.filter(
        (m) => !ids.includes(String(m._id))
      );

      project.members = employees.map((e) => e._id);

      added.forEach((e) =>
        addActivity(
          project,
          `${e.name} joined the project`,
          req.user.name
        )
      );

      removed.forEach((m) =>
        addActivity(
          project,
          `${m.name} left the project`,
          req.user.name
        )
      );
    }

    await project.save();

    await project.populate("members", PERSON_FIELDS);
    await project.populate("teamTasks.assignedTo", PERSON_FIELDS);

    const io = getIo(req);

    removed.forEach((m) => {
      io?.to(`employee:${m.employeeId}`).emit("project:deleted", {
        id: String(project._id),
      });
    });

    emitProject(io, "project:updated", project);

    logger.info("Project updated", {
      type: "audit",
      action: "project_update",
      projectId: String(project._id),
      added: added.map((e) => e.employeeId),
      removed: removed.map((m) => m.employeeId),
      by: req.user.employeeId,
    });

    res.json({
      message: "Project updated.",
      project: serializeProject(project),
    });

    safely(async () => {
      if (added.length) {
        await notifyAllEmployees(io, added, {
          title: "Added to a project",
          message: `${req.user.name} added you to "${project.name}"`,
          type: "project_assigned",
        });
      }

      if (removed.length) {
        await notifyAllEmployees(io, removed, {
          title: "Removed from a project",
          message: `${req.user.name} removed you from "${project.name}"`,
          type: "project_removed",
        });
      }
    });
  } catch (error) {
    next(error);
  }
};

/* ---------------- DELETE PROJECT ---------------- */

exports.deleteProject = async (req, res, next) => {
  try {
    const project = await loadProject(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: "Project not found.",
      });
    }

    if (!canManageProject(project, req.user)) {
      return res.status(403).json({
        message: "You cannot delete this project.",
      });
    }

    const id = String(project._id);
    const name = project.name;

    const members = project.members.map((m) => ({
      _id: m._id,
      employeeId: m.employeeId,
    }));

    await project.deleteOne();

    const io = getIo(req);

    io?.to(["managers", ...memberRooms(members)]).emit(
      "project:deleted",
      { id }
    );

    logger.info("Project deleted", {
      type: "audit",
      action: "project_delete",
      projectId: id,
      name,
      by: req.user.employeeId,
    });

    res.json({ message: "Project deleted." });

    safely(() =>
      notifyAllEmployees(io, members, {
        title: "Project removed",
        message: `${req.user.name} deleted the project "${name}"`,
        type: "project_removed",
      })
    );
  } catch (error) {
    next(error);
  }
};

/* ---------------- MILESTONES ---------------- */

exports.addMilestone = async (req, res, next) => {
  try {
    const text = String(req.body.text || "").trim();

    if (!text) {
      return res.status(400).json({
        message: "Enter the milestone text.",
      });
    }

    const project = await loadProject(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: "Project not found.",
      });
    }

    project.milestones.push({ text });

    addActivity(
      project,
      `Milestone added: "${text}"`,
      req.user.name
    );

    await project.save();

    const io = getIo(req);

    emitProject(io, "project:updated", project);

    logger.info("Milestone added", {
      type: "audit",
      action: "milestone_add",
      projectId: String(project._id),
      by: req.user.employeeId,
    });

    res.status(201).json({
      project: serializeProject(project),
    });

    notifyProject(io, project, req.user, {
      title: "New milestone",
      message: `${req.user.name} added "${text}" to "${project.name}"`,
      type: "project_milestone",
    });
  } catch (error) {
    next(error);
  }
};

exports.removeMilestone = async (req, res, next) => {
  try {
    const project = await loadProject(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: "Project not found.",
      });
    }

    const milestone = project.milestones.id(req.params.milestoneId);

    if (!milestone) {
      return res.status(404).json({
        message: "Milestone not found.",
      });
    }

    const text = milestone.text;

    project.milestones.pull(req.params.milestoneId);

    addActivity(
      project,
      `Milestone removed: "${text}"`,
      req.user.name
    );

    await project.save();

    emitProject(getIo(req), "project:updated", project);

    logger.info("Milestone removed", {
      type: "audit",
      action: "milestone_remove",
      projectId: String(project._id),
      by: req.user.employeeId,
    });

    res.json({
      project: serializeProject(project),
    });
  } catch (error) {
    next(error);
  }
};

exports.toggleMilestone = async (req, res, next) => {
  try {
    const project = await loadProject(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: "Project not found.",
      });
    }

    if (!canAccess(project, req.user)) {
      return res.status(403).json({
        message: "You are not a member of this project.",
      });
    }

    if (project.status === "completed") {
      return res.status(409).json({
        message: "This project is already completed.",
      });
    }

    const milestone = project.milestones.id(req.params.milestoneId);

    if (!milestone) {
      return res.status(404).json({
        message: "Milestone not found.",
      });
    }

    milestone.done = !milestone.done;
    milestone.doneBy = milestone.done ? req.user._id : null;
    milestone.doneAt = milestone.done ? new Date() : null;

    if (milestone.done && project.status === "planning") {
      project.status = "inprogress";
    }

    addActivity(
      project,
      milestone.done
        ? `${req.user.name} completed "${milestone.text}"`
        : `${req.user.name} reopened "${milestone.text}"`,
      req.user.name
    );

    await project.save();

    const io = getIo(req);

    emitProject(io, "project:updated", project);

    logger.info("Milestone toggled", {
      type: "audit",
      action: "milestone_toggle",
      projectId: String(project._id),
      done: milestone.done,
      by: req.user.employeeId,
    });

    res.json({
      project: serializeProject(project),
    });

    notifyProject(io, project, req.user, {
      title: milestone.done
        ? "Milestone completed"
        : "Milestone reopened",

      message: `${req.user.name} ${
        milestone.done ? "completed" : "reopened"
      } "${milestone.text}" in "${project.name}"`,

      type: "project_milestone",
    });
  } catch (error) {
    next(error);
  }
};

/* ---------------- PROJECT STATUS ---------------- */

exports.updateStatus = async (req, res, next) => {
  try {
    const status = String(req.body.status || "").toLowerCase();

    if (!STATUSES.includes(status)) {
      return res.status(400).json({
        message: "Invalid project status.",
      });
    }

    const project = await loadProject(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: "Project not found.",
      });
    }

    if (!canAccess(project, req.user)) {
      return res.status(403).json({
        message: "You are not a member of this project.",
      });
    }

    if (!isManager(req.user)) {
      if (project.status === "completed") {
        return res.status(409).json({
          message: "Only the manager can reopen a completed project.",
        });
      }

      if (!MEMBER_MOVABLE.includes(status)) {
        return res.status(403).json({
          message: "Only the manager can complete or reset a project.",
        });
      }
    }

    if (project.status === status) {
      return res.json({
        project: serializeProject(project),
      });
    }

    project.status = status;
    project.completedAt =
      status === "completed" ? new Date() : null;

    addActivity(
      project,
      `${req.user.name} moved the project to ${STATUS_LABEL[status]}`,
      req.user.name
    );

    await project.save();

    const io = getIo(req);

    emitProject(io, "project:updated", project);

    logger.info("Project status changed", {
      type: "audit",
      action: "project_status",
      projectId: String(project._id),
      status,
      by: req.user.employeeId,
    });

    res.json({
      project: serializeProject(project),
    });

    notifyProject(io, project, req.user, {
      title:
        status === "review"
          ? "Project ready for review"
          : status === "completed"
            ? "Project completed"
            : "Project status updated",

      message: `${req.user.name} moved "${project.name}" to ${STATUS_LABEL[status]}`,

      type: "project_status",
    });
  } catch (error) {
    next(error);
  }
};

/* ---------------- PROJECT TEAM TASKS ---------------- */

exports.createTeamTask = async (req, res, next) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        message: "Only managers can create team tasks.",
      });
    }

    const project = await loadProject(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: "Project not found.",
      });
    }

    const title = String(req.body.title || "").trim();
    const description = String(req.body.description || "").trim();
    const priority = String(req.body.priority || "medium").toLowerCase();
    const status = String(req.body.status || "todo").toLowerCase();
    const dueDate = String(req.body.dueDate || "");
    const assignedIds = uniqueIds(req.body.assignedTo);

    if (!title) {
      return res.status(400).json({
        message: "Enter a task title.",
      });
    }

    if (!TASK_PRIORITIES.includes(priority)) {
      return res.status(400).json({
        message: "Invalid task priority.",
      });
    }

    if (!TASK_STATUSES.includes(status)) {
      return res.status(400).json({
        message: "Invalid task status.",
      });
    }

    if (!assignedIds.length) {
      return res.status(400).json({
        message: "Assign the task to at least one project member.",
      });
    }

    if (!assignedIds.every((id) => mongoose.isValidObjectId(id))) {
      return res.status(400).json({
        message: "Invalid employee selected.",
      });
    }

    const projectMemberIds = project.members.map((member) =>
      String(member._id || member)
    );

    if (!assignedIds.every((id) => projectMemberIds.includes(id))) {
      return res.status(400).json({
        message: "Tasks can only be assigned to project members.",
      });
    }

    project.teamTasks.push({
      title,
      description,
      priority,
      dueDate,
      assignedTo: assignedIds,
      createdBy: req.user._id,
      status,
    });

    addActivity(
      project,
      `${req.user.name} created team task "${title}"`,
      req.user.name
    );

    await project.save();

    await project.populate("members", PERSON_FIELDS);
    await project.populate("teamTasks.assignedTo", PERSON_FIELDS);

    const io = getIo(req);

    emitProject(io, "project:updated", project);

    logger.info("Team task created", {
      type: "audit",
      action: "project_task_create",
      projectId: String(project._id),
      taskTitle: title,
      by: req.user.employeeId,
    });

    res.status(201).json({
      message: "Team task created successfully.",
      project: serializeProject(project),
    });

    const assignedMembers = (project.members || []).filter((member) =>
      assignedIds.includes(String(member._id || member))
    );

    safely(() =>
      notifyAllEmployees(io, assignedMembers, {
        title: "New team task assigned",
        message: `${req.user.name} assigned you "${title}" in "${project.name}"`,
        type: "project_task",
        relatedProject: project._id,
      })
    );
  } catch (error) {
    next(error);
  }
};

exports.updateTeamTask = async (req, res, next) => {
  try {
    if (!isManager(req.user)) {
      return res.status(403).json({
        message: "Only managers can update team task details.",
      });
    }

    const project = await loadProject(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: "Project not found.",
      });
    }

    const task = project.teamTasks.id(req.params.taskId);

    if (!task) {
      return res.status(404).json({
        message: "Team task not found.",
      });
    }

    const previousAssignees = (task.assignedTo || []).map((p) =>
      String(p._id || p)
    );
    const previousDueDate = task.dueDate || "";
    const previousStatus = task.status;

    if (req.body.title !== undefined) {
      const title = String(req.body.title || "").trim();
      if (!title) {
        return res.status(400).json({ message: "Enter a task title." });
      }
      task.title = title;
    }

    if (req.body.description !== undefined) {
      task.description = String(req.body.description || "").trim();
    }

    if (req.body.priority !== undefined) {
      const priority = String(req.body.priority || "").toLowerCase();
      if (!TASK_PRIORITIES.includes(priority)) {
        return res.status(400).json({ message: "Invalid task priority." });
      }
      task.priority = priority;
    }

    if (req.body.dueDate !== undefined) {
      task.dueDate = String(req.body.dueDate || "");
    }

    if (req.body.status !== undefined) {
      const status = String(req.body.status || "").toLowerCase();
      if (!TASK_STATUSES.includes(status)) {
        return res.status(400).json({ message: "Invalid task status." });
      }
      task.status = status;
    }

    let newlyAssignedIds = [];

    if (req.body.assignedTo !== undefined) {
      const assignedIds = uniqueIds(req.body.assignedTo);
      if (!assignedIds.length) {
        return res.status(400).json({
          message: "Assign the task to at least one project member.",
        });
      }
      if (!assignedIds.every((id) => mongoose.isValidObjectId(id))) {
        return res.status(400).json({ message: "Invalid employee selected." });
      }
      const projectMemberIds = project.members.map((member) =>
        String(member._id || member)
      );
      if (!assignedIds.every((id) => projectMemberIds.includes(id))) {
        return res.status(400).json({
          message: "Tasks can only be assigned to project members.",
        });
      }
      newlyAssignedIds = assignedIds.filter(
        (id) => !previousAssignees.includes(id)
      );
      task.assignedTo = assignedIds;
    }

    task.updatedAt = new Date();
    addActivity(
      project,
      `${req.user.name} updated team task "${task.title}"`,
      req.user.name
    );

    await project.save();
    await project.populate("members", PERSON_FIELDS);
    await project.populate("teamTasks.assignedTo", PERSON_FIELDS);

    const io = getIo(req);
    emitProject(io, "project:updated", project);

    res.json({
      message: "Team task updated successfully.",
      project: serializeProject(project),
    });

    safely(async () => {
      const currentAssigneeIds = (task.assignedTo || []).map((p) =>
        String(p._id || p)
      );
      const notifyTargets = (project.members || []).filter((member) =>
        currentAssigneeIds.includes(String(member._id || member))
      );

      if (newlyAssignedIds.length > 0) {
        const addedMembers = notifyTargets.filter((m) =>
          newlyAssignedIds.includes(String(m._id || m))
        );
        await notifyAllEmployees(io, addedMembers, {
          title: "Team task assigned",
          message: `${req.user.name} assigned you "${task.title}" in "${project.name}"`,
          type: "project_task",
          relatedProject: project._id,
        });
      } else if (
        (req.body.dueDate !== undefined && task.dueDate !== previousDueDate) ||
        (req.body.status !== undefined && task.status !== previousStatus)
      ) {
        await notifyAllEmployees(io, notifyTargets, {
          title: "Team task updated",
          message: `${req.user.name} updated "${task.title}" in "${project.name}"`,
          type: "project_task",
          relatedProject: project._id,
        });
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.updateTeamTaskStatus = async (req, res, next) => {
  try {
    const status = String(req.body.status || "").toLowerCase();

    if (!TASK_STATUSES.includes(status)) {
      return res.status(400).json({
        message: "Invalid task status.",
      });
    }

    const project = await loadProject(req.params.id);

    if (!project) {
      return res.status(404).json({
        message: "Project not found.",
      });
    }

    if (!canAccess(project, req.user)) {
      return res.status(403).json({
        message: "You are not a member of this project.",
      });
    }

    const task = project.teamTasks.id(req.params.taskId);

    if (!task) {
      return res.status(404).json({
        message: "Team task not found.",
      });
    }

    const assigned = (task.assignedTo || []).some((person) =>
      sameId(person._id || person, req.user._id)
    );

    if (!isManager(req.user) && !assigned) {
      return res.status(403).json({
        message: "You can only update tasks assigned to you.",
      });
    }

    const previousStatus = task.status;

    if (previousStatus === status) {
      return res.json({
        message: "Task status is already up to date.",
        project: serializeProject(project),
      });
    }

    task.status = status;
    task.updatedAt = new Date();

    addActivity(
      project,
      `${req.user.name} changed "${task.title}" from ${previousStatus} to ${status}`,
      req.user.name
    );

    await project.save();

    await project.populate("members", PERSON_FIELDS);
    await project.populate("teamTasks.assignedTo", PERSON_FIELDS);

    const io = getIo(req);

    emitProject(io, "project:updated", project);

    logger.info("Team task status updated", {
      type: "audit",
      action: "project_task_status",
      projectId: String(project._id),
      taskId: String(task._id),
      status,
      by: req.user.employeeId,
    });

    res.json({
      message: "Team task status updated.",
      project: serializeProject(project),
    });

    notifyProject(io, project, req.user, {
      title: "Team task updated",
      message: `${req.user.name} changed "${task.title}" to ${status}`,
      type: "project_task",
    });
  } catch (error) {
    next(error);
  }
};

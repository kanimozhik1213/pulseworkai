
const mongoose = require("mongoose");

// ==========================================
// TEAM TASK SCHEMA
// ==========================================

const teamTaskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
    },

    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },

    status: {
      type: String,
      enum: ["todo", "inprogress", "review", "done"],
      default: "todo",
    },

    assignedTo: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
      },
    ],

    dueDate: {
      type: String,
      default: "",
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// MILESTONE SCHEMA
// ==========================================

const milestoneSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
    },

    done: {
      type: Boolean,
      default: false,
    },

    doneBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },

    doneAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// PROJECT SCHEMA
// ==========================================

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
    },

    type: {
      type: String,
      enum: ["individual", "group"],
      default: "individual",
    },

    // Link this project to its TaskGroup
    taskGroupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TaskGroup",
      default: null,
    },

    status: {
      type: String,
      enum: ["planning", "inprogress", "review", "completed"],
      default: "planning",
    },

    dueDate: {
      type: String,
      default: "",
    },

    completedAt: {
      type: Date,
      default: null,
    },

    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
      },
    ],

    milestones: {
      type: [milestoneSchema],
      default: [],
    },

    teamTasks: {
      type: [teamTaskSchema],
      default: [],
    },

    activity: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// INDEXES
// ==========================================

projectSchema.index({ members: 1 });
projectSchema.index({ createdBy: 1 });
projectSchema.index({ type: 1, status: 1 });
projectSchema.index({ taskGroupId: 1 });

// ==========================================
// EXPORT MODEL
// ==========================================

const Project =
  mongoose.models.Project ||
  mongoose.model("Project", projectSchema);

module.exports = Project;

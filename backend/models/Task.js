
const mongoose = require("mongoose");

const subtaskSchema = new mongoose.Schema({
  text: {
    type: String,
    required: true,
    trim: true,
  },
  done: {
    type: Boolean,
    default: false,
  },
});

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    priority: {
      type: String,
      enum: ["Low", "Medium", "High"],
      default: "Medium",
    },

    status: {
      type: String,
      enum: [
        "todo",
        "inprogress",
        "pending_approval",
        "revision_requested",
        "done",
      ],
      default: "todo",
    },

    correctionMessage: {
      type: String,
      default: "",
    },

    submittedAt: {
      type: Date,
      default: null,
    },

    completedAt: {
      type: Date,
      default: null,
    },

    dueDate: {
      type: String,
      default: "",
    },

    tags: {
      type: [String],
      default: [],
    },

    subtasks: {
      type: [subtaskSchema],
      default: [],
    },

    // Employee assigned to the task.
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
      index: true,
    },

    // Team assigned to the task.
    assignedGroup: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TaskGroup",
      default: null,
      index: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.Task ||
  mongoose.model("Task", taskSchema);

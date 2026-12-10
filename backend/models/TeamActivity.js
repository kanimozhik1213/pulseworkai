
const mongoose = require("mongoose");

const teamActivitySchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TaskGroup",
      required: true,
      index: true,
    },

    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },

    type: {
      type: String,
      enum: [
        "task_created",
        "task_started",
        "task_completed",
        "task_submitted",
        "file_uploaded",
        "project_updated",
      ],
      required: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    relatedTask: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

teamActivitySchema.index({
  group: 1,
  createdAt: -1,
});

module.exports =
  mongoose.models.TeamActivity ||
  mongoose.model("TeamActivity", teamActivitySchema);

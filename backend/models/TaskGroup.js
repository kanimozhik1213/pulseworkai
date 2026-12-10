const mongoose = require("mongoose");

const taskGroupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Group name is required"],
      trim: true,
      maxlength: 60,
    },

    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
        required: true,
      },
    ],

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

taskGroupSchema.index({ members: 1 });

const TaskGroup =
  mongoose.models.TaskGroup ||
  mongoose.model("TaskGroup", taskGroupSchema);

module.exports = TaskGroup;
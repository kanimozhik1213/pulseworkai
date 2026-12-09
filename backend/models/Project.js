const mongoose = require("mongoose");

const milestoneSchema = new mongoose.Schema({
  text: { type: String, required: true, trim: true },
  done: { type: Boolean, default: false },
  doneBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Employee",
    default: null,
  },
  doneAt: { type: Date, default: null },
});

const activitySchema = new mongoose.Schema(
  {
    text: { type: String, required: true },
    by: { type: String, default: "" },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 3 },
    description: { type: String, default: "", trim: true },

    // individual = 1 member, group = 2 or more members (no upper limit)
    type: {
      type: String,
      enum: ["individual", "group"],
      default: "individual",
    },

    status: {
      type: String,
      enum: ["planning", "inprogress", "review", "completed"],
      default: "planning",
    },

    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
      },
    ],

    milestones: { type: [milestoneSchema], default: [] },
    activity: { type: [activitySchema], default: [] },

    dueDate: { type: String, default: "" },
    completedAt: { type: Date, default: null },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },
  },
  { timestamps: true }
);

projectSchema.index({ members: 1 });

module.exports =
  mongoose.models.Project || mongoose.model("Project", projectSchema);

const mongoose = require("mongoose");

const projectReportSchema = new mongoose.Schema(
  {
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },

    originalName: {
      type: String,
      required: true,
    },

    filename: {
      type: String,
      required: true,
    },

    url: {
      type: String,
      required: true,
    },

    publicId: {
      type: String,
      required: true,
    },

    resourceType: {
      type: String,
      default: "raw",
    },

    size: {
      type: Number,
      default: 0,
    },

    mimetype: {
      type: String,
      default: "",
    },

    extractedText: {
      type: String,
      required: true,
    },

    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
  },
  { timestamps: true }
);

projectReportSchema.index({ project: 1, createdAt: -1 });

module.exports =
  mongoose.models.ProjectReport ||
  mongoose.model("ProjectReport", projectReportSchema);

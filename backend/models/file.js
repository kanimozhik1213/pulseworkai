const mongoose = require("mongoose");

const fileSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    resourceType: { type: String, default: "image" },
    size: { type: Number, default: 0 },
    mimetype: { type: String, default: "" },
    fileType: {
      type: String,
      enum: ["profile", "document"],
      required: true,
    },
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },
    uploadedBy: { type: String, default: "manager" },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.File || mongoose.model("File", fileSchema);
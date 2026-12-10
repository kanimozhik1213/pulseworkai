
const mongoose = require("mongoose");

const employeeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
    },

    // Assigned by the manager after registration
    employeeId: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },

    // Assigned by the manager after registration
    role: {
      type: String,
      trim: true,
      default: "",
    },

    accountRole: {
      type: String,
      enum: ["manager", "employee"],
      default: "employee",
    },

    approvalStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "approved",
    },

    skills: {
      type: [String],
      default: [],
    },

    password: {
      type: String,
      required: true,
    },

    failedLoginAttempts: {
      type: Number,
      default: 0,
    },

    lockUntil: {
      type: Date,
      default: null,
    },

    profileImage: {
      url: {
        type: String,
        default: "",
      },
      publicId: {
        type: String,
        default: "",
      },
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.Employee ||
  mongoose.model("Employee", employeeSchema);

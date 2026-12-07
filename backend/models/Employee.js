
const mongoose = require("mongoose");

const employeeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    employeeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    // Job designation: Developer, Designer, etc.
    role: {
      type: String,
      required: true,
      trim: true,
    },

    // Login permission: manager or employee
    accountRole: {
      type: String,
      enum: ["manager", "employee"],
      default: "employee",
    },

    skills: {
      type: [String],
      default: [],
    },

    password: {
      type: String,
      required: true,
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

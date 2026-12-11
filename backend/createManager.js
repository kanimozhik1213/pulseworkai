
require("dotenv").config({
  path: require("path").join(__dirname, "upload", ".env"),
});

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const connectDB = require("./config/dbConfig");
const Employee = require("./models/Employee");

// Manager details
const MANAGER = {
  name: "PulseWorks Manager",
  employeeId: "manager001",
  password: process.env.MANAGER_PASSWORD,
  role: "Manager",
  accountRole: "manager",
  skills: ["Management"],
};

async function createManager() {
  try {
    if (!MANAGER.password || MANAGER.password.length < 8) {
      throw new Error(
        "Set MANAGER_PASSWORD in your .env file (minimum 8 characters)."
      );
    }

    await connectDB();

    const existingManager = await Employee.findOne({
      employeeId: MANAGER.employeeId,
    });

    if (existingManager) {
      if (existingManager.accountRole === "manager") {
        if (process.argv.includes("--update")) {
          existingManager.password = await bcrypt.hash(MANAGER.password, 12);
          existingManager.failedLoginAttempts = 0;
          existingManager.lockUntil = null;
          existingManager.approvalStatus = "approved";
          await existingManager.save();
          console.log("Manager password updated successfully.");
          return;
        }
        console.log("Manager account already exists.");
        return;
      }

      throw new Error(
        "This Employee ID already belongs to another account."
      );
    }

    const hashedPassword = await bcrypt.hash(
      MANAGER.password,
      12
    );

    await Employee.create({
      ...MANAGER,
      password: hashedPassword,
    });

    console.log("Manager created successfully!");
    console.log("Manager ID:", MANAGER.employeeId);
  } catch (error) {
    console.error("Manager setup failed:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

createManager();

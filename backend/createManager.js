
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const readline = require("readline");

require("dotenv").config({
  path: require("path").join(__dirname, "upload", ".env"),
});

const connectDB = require("./config/dbConfig");
const Employee = require("./models/Employee");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (question) => {
  return new Promise((resolve) => {
    rl.question(question, resolve);
  });
};

async function createManager() {
  try {
    // Connect to MongoDB
    await connectDB();

    console.log("\n=== PulseWorks AI Manager Setup ===\n");

    const name = await ask("Enter manager name: ");
    const password = await ask("Create manager password: ");

    const employeeId = "manager001";

    // Validate inputs
    if (!name.trim() || !password.trim()) {
      throw new Error("Name and password cannot be empty.");
    }

    if (password.length < 8) {
      throw new Error("Password must contain at least 8 characters.");
    }

    // Check whether Manager already exists
    const existingManager = await Employee.findOne({
      employeeId,
    });

    if (existingManager) {
      if (existingManager.accountRole === "manager") {
        console.log("\nA Manager account already exists.");
        console.log("No duplicate account was created.");
        return;
      }

      throw new Error(
        "manager001 already belongs to another account. Choose a different setup ID or check the existing account."
      );
    }

    // Hash password using bcrypt
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create ONE Manager account
    await Employee.create({
      name: name.trim(),
      employeeId: employeeId,
      role: "Manager",
      accountRole: "manager",
      skills: [],
      password: hashedPassword,
    });

    console.log("\nManager account created successfully!");
    console.log("Manager ID: manager001");
    console.log("Password: Your chosen password");
    console.log("Password is securely hashed in MongoDB.");

  } catch (error) {
    console.error("\nManager setup failed:", error.message);
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
}

createManager();

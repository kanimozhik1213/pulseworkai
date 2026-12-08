
const express = require("express");
const router = express.Router();

const employeeController = require("../controller/employeeController");

const {
  protect,
  managerOnly,
  selfOrManager,
} = require("../middleware/authMiddleware");

// ======================================
// PUBLIC ROUTE - EMPLOYEE / MANAGER LOGIN
// ======================================
router.post("/login", employeeController.loginEmployee);

// ======================================
// MANAGER-ONLY ROUTES
// ======================================

// Get all employees
router.get(
  "/",
  protect,
  managerOnly,
  employeeController.getEmployees
);

// Create employee
router.post(
  "/",
  protect,
  managerOnly,
  employeeController.createEmployee
);
router.post("/login", employeeController.loginEmployee);
router.post("/logout", employeeController.logoutEmployee);
router.get("/me", protect, employeeController.getCurrentEmployee);
// Update employee
router.put(
  "/:id",
  protect,
  managerOnly,
  employeeController.updateEmployee
);

// Delete employee
router.delete(
  "/:id",
  protect,
  managerOnly,
  employeeController.deleteEmployee
);

// ======================================
// PROTECTED PROFILE ROUTE
// Manager can view anyone.
// Employee can view only their own profile.
// ======================================
router.get(
  "/:id",
  protect,
  selfOrManager,
  employeeController.getEmployeeById
);

module.exports = router;

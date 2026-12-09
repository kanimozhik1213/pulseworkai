
const express = require("express");
const router = express.Router();

const employeeController = require("../controller/employeeController");

const {
  protect,
  managerOnly,
  selfOrManager,
} = require("../middleware/authMiddleware");

// ======================================
// PUBLIC AUTHENTICATION ROUTES
// ======================================

// Manager and Employee login
router.post("/login", employeeController.loginEmployee);

// Logout
router.post("/logout", employeeController.logoutEmployee);

// ======================================
// PROTECTED AUTHENTICATION ROUTES
// ======================================

// Restore session using HttpOnly cookie
router.get(
  "/me",
  protect,
  employeeController.getCurrentEmployee
);

// ======================================
// MANAGER ONLY ROUTES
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
// EMPLOYEE / MANAGER PROFILE ACCESS
// ======================================

router.get(
  "/:id",
  protect,
  selfOrManager,
  employeeController.getEmployeeById
);

module.exports = router;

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

router.post("/register", employeeController.registerEmployee);
router.post("/login", employeeController.loginEmployee);
router.post("/logout", employeeController.logoutEmployee);

// ======================================
// PROTECTED AUTHENTICATION ROUTES
// ======================================

router.get(
  "/me",
  protect,
  employeeController.getCurrentEmployee
);

// ======================================
// MANAGER ONLY ROUTES
// ======================================

router.get(
  "/",
  protect,
  managerOnly,
  employeeController.getEmployees
);

// Existing pending employee routes
router.get(
  "/pending",
  protect,
  managerOnly,
  employeeController.getPendingEmployees
);

router.patch(
  "/:id/approve",
  protect,
  managerOnly,
  employeeController.approveEmployee
);

router.patch(
  "/:id/reject",
  protect,
  managerOnly,
  employeeController.rejectEmployee
);

// ======================================
// MANAGER: EMAIL REGISTRATION REQUESTS
// ======================================

router.get(
  "/registration-requests",
  protect,
  managerOnly,
  employeeController.getRegistrationRequests
);

router.post(
  "/registration-requests/:requestId/approve",
  protect,
  managerOnly,
  employeeController.approveRegistrationRequest
);

router.patch(
  "/registration-requests/:requestId/reject",
  protect,
  managerOnly,
  employeeController.rejectRegistrationRequest
);

// ======================================
// MANAGER: EMPLOYEE MANAGEMENT
// ======================================

router.post(
  "/",
  protect,
  managerOnly,
  employeeController.createEmployee
);

router.put(
  "/:id",
  protect,
  managerOnly,
  employeeController.updateEmployee
);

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
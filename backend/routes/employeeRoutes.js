
const express = require("express");
const router = express.Router();

const employeeController = require("../controller/employeeController");

const {
  protect,
  managerOnly,
  selfOrManager,
} = require("../middleware/authMiddleware");

// Login
router.post("/login", employeeController.loginEmployee);

// Manager-only routes
router.get(
  "/",
  protect,
  managerOnly,
  employeeController.getEmployees
);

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

// An employee can view their own profile.
// A manager can view any employee profile.
router.get(
  "/:id",
  protect,
  selfOrManager,
  employeeController.getEmployeeById
);

module.exports = router;

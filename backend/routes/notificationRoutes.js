const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");

const notificationController = require(
  "../controller/notificationController"
);

router.use(protect);

router.get("/", notificationController.getMyNotifications);

router.patch("/read-all", notificationController.markAllRead);

router.patch("/:id/read", notificationController.markRead);

router.delete("/", notificationController.clearAll);

module.exports = router;
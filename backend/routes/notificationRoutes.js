const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const controller = require("../controller/notificationController");

router.use(protect);

router.get("/", controller.getMyNotifications);
router.patch("/read-all", controller.markAllRead); // keep above /:id/read
router.patch("/:id/read", controller.markRead);
router.delete("/", controller.clearAll);

module.exports = router;
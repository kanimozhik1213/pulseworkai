const Notification = require("../models/Notification");

// GET /api/notifications
exports.getMyNotifications = async (req, res, next) => {
  try {
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({
        recipient: req.user._id,
      })
        .sort({ createdAt: -1 })
        .limit(50),

      Notification.countDocuments({
        recipient: req.user._id,
        isRead: false,
      }),
    ]);

    return res.json({
      notifications,
      unreadCount,
    });
  } catch (error) {
    return next(error);
  }
};

// PATCH /api/notifications/read-all
exports.markAllRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      {
        recipient: req.user._id,
        isRead: false,
      },
      {
        isRead: true,
      }
    );

    return res.json({
      message: "All notifications marked as read.",
    });
  } catch (error) {
    return next(error);
  }
};

// PATCH /api/notifications/:id/read
exports.markRead = async (req, res, next) => {
  try {
    await Notification.updateOne(
      {
        _id: req.params.id,
        recipient: req.user._id,
      },
      {
        isRead: true,
      }
    );

    return res.json({
      message: "Notification marked as read.",
    });
  } catch (error) {
    return next(error);
  }
};

// DELETE /api/notifications
exports.clearAll = async (req, res, next) => {
  try {
    await Notification.deleteMany({
      recipient: req.user._id,
    });

    return res.json({
      message: "Notifications cleared.",
    });
  } catch (error) {
    return next(error);
  }
};
const mongoose = require("mongoose");
const Notification = require("../models/Notification");

const getUserId = (req) => req.user?._id || req.user?.id;

// GET /api/notifications
exports.getMyNotifications = async (req, res, next) => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required.",
      });
    }

    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ recipient: userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate("relatedTask", "title status")
        .populate("relatedGroup", "name")
        .lean(),

      Notification.countDocuments({
        recipient: userId,
        isRead: false,
      }),
    ]);

    return res.status(200).json({
      success: true,
      notifications,
      unreadCount,
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/notifications/read-all
exports.markAllRead = async (req, res, next) => {
  try {
    const userId = getUserId(req);

    await Notification.updateMany(
      {
        recipient: userId,
        isRead: false,
      },
      {
        $set: { isRead: true },
      }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read.",
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/notifications/:id/read
exports.markRead = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const notificationId = req.params.id;

    if (!mongoose.isValidObjectId(notificationId)) {
      return res.status(400).json({
        message: "Invalid notification ID.",
      });
    }

    const notification = await Notification.findOneAndUpdate(
      {
        _id: notificationId,
        recipient: userId,
      },
      {
        $set: { isRead: true },
      },
      {
        new: true,
      }
    );

    if (!notification) {
      return res.status(404).json({
        message: "Notification not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification marked as read.",
      notification,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/notifications
exports.clearAll = async (req, res, next) => {
  try {
    const userId = getUserId(req);

    await Notification.deleteMany({
      recipient: userId,
    });

    return res.status(200).json({
      success: true,
      message: "Notifications cleared.",
    });
  } catch (error) {
    next(error);
  }
};
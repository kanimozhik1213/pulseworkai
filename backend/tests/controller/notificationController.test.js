
jest.mock("../../models/Notification", () => ({
  find: jest.fn(),
  countDocuments: jest.fn(),
  updateMany: jest.fn(),
  findOneAndUpdate: jest.fn(),
  deleteMany: jest.fn(),
}));

const Notification = require("../../models/Notification");

const {
  getMyNotifications,
  markAllRead,
  markRead,
  clearAll,
} = require("../../controller/notificationController");

const { mockRes } = require("../helpers/http");

describe("Notification Controller", () => {
  let req;
  let res;
  let next;

  const validNotificationId = "507f1f77bcf86cd799439011";

  beforeEach(() => {
    jest.clearAllMocks();

    req = {
      user: {
        _id: "507f1f77bcf86cd799439011",
      },
      params: {
        id: validNotificationId,
      },
    };

    res = mockRes();
    next = jest.fn();
  });

  describe("getMyNotifications", () => {
    test("returns notifications and unread count", async () => {
      const notifications = [
        {
          _id: validNotificationId,
          title: "New Task",
          isRead: false,
        },
      ];

      const limit = jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue(notifications),
          }),
        }),
      });

      const sort = jest.fn().mockReturnValue({ limit });

      Notification.find.mockReturnValue({ sort });
      Notification.countDocuments.mockResolvedValue(1);

      await getMyNotifications(req, res, next);

      expect(Notification.find).toHaveBeenCalledWith({
        recipient: req.user._id,
      });

      expect(sort).toHaveBeenCalledWith({
        createdAt: -1,
      });

      expect(limit).toHaveBeenCalledWith(50);

      expect(Notification.countDocuments).toHaveBeenCalledWith({
        recipient: req.user._id,
        isRead: false,
      });

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        notifications,
        unreadCount: 1,
      });

      expect(next).not.toHaveBeenCalled();
    });

    test("passes database errors to next", async () => {
      const error = new Error("Database error");

      Notification.find.mockImplementation(() => {
        throw error;
      });

      await getMyNotifications(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });

    test("returns 401 when user is missing", async () => {
      req.user = null;

      await getMyNotifications(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);

      expect(res.json).toHaveBeenCalledWith({
        message: "Authentication required.",
      });

      expect(Notification.find).not.toHaveBeenCalled();
    });
  });

  describe("markAllRead", () => {
    test("marks all unread notifications as read", async () => {
      Notification.updateMany.mockResolvedValue({
        modifiedCount: 2,
      });

      await markAllRead(req, res, next);

      expect(Notification.updateMany).toHaveBeenCalledWith(
        {
          recipient: req.user._id,
          isRead: false,
        },
        {
          $set: {
            isRead: true,
          },
        }
      );

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "All notifications marked as read.",
      });

      expect(next).not.toHaveBeenCalled();
    });

    test("passes database errors to next", async () => {
      const error = new Error("Update failed");

      Notification.updateMany.mockRejectedValue(error);

      await markAllRead(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("markRead", () => {
    test("marks only the user's notification as read", async () => {
      const notification = {
        _id: validNotificationId,
        isRead: true,
      };

      Notification.findOneAndUpdate.mockResolvedValue(notification);

      await markRead(req, res, next);

      expect(Notification.findOneAndUpdate).toHaveBeenCalledWith(
        {
          _id: validNotificationId,
          recipient: req.user._id,
        },
        {
          $set: {
            isRead: true,
          },
        },
        {
          new: true,
        }
      );

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Notification marked as read.",
        notification,
      });

      expect(next).not.toHaveBeenCalled();
    });

    test("returns 400 for an invalid notification ID", async () => {
      req.params.id = "invalid-id";

      await markRead(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);

      expect(res.json).toHaveBeenCalledWith({
        message: "Invalid notification ID.",
      });

      expect(Notification.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test("returns 404 when notification does not belong to user", async () => {
      Notification.findOneAndUpdate.mockResolvedValue(null);

      await markRead(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);

      expect(res.json).toHaveBeenCalledWith({
        message: "Notification not found.",
      });
    });

    test("passes database errors to next", async () => {
      const error = new Error("Update failed");

      Notification.findOneAndUpdate.mockRejectedValue(error);

      await markRead(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });

  describe("clearAll", () => {
    test("deletes all notifications belonging to the user", async () => {
      Notification.deleteMany.mockResolvedValue({
        deletedCount: 3,
      });

      await clearAll(req, res, next);

      expect(Notification.deleteMany).toHaveBeenCalledWith({
        recipient: req.user._id,
      });

      expect(res.status).toHaveBeenCalledWith(200);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Notifications cleared.",
      });

      expect(next).not.toHaveBeenCalled();
    });

    test("passes database errors to next", async () => {
      const error = new Error("Delete failed");

      Notification.deleteMany.mockRejectedValue(error);

      await clearAll(req, res, next);

      expect(next).toHaveBeenCalledWith(error);
    });
  });
});

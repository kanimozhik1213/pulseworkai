
jest.mock("../../models/Notification", () => ({
  find: jest.fn(),
  countDocuments: jest.fn(),
  updateMany: jest.fn(),
  updateOne: jest.fn(),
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

  beforeEach(() => {
    jest.clearAllMocks();

    req = {
      user: {
        _id: "employee-db-1",
      },
      params: {
        id: "notification-1",
      },
    };

    res = mockRes();
    next = jest.fn();
  });

  describe("getMyNotifications", () => {
    test("returns notifications and unread count", async () => {
      const notifications = [
        {
          _id: "notification-1",
          title: "New Task",
          isRead: false,
        },
      ];

      const limit = jest.fn().mockResolvedValue(notifications);

      const sort = jest.fn().mockReturnValue({
        limit,
      });

      Notification.find.mockReturnValue({
        sort,
      });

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

      expect(res.json).toHaveBeenCalledWith({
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
          isRead: true,
        }
      );

      expect(res.json).toHaveBeenCalledWith({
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
      Notification.updateOne.mockResolvedValue({
        modifiedCount: 1,
      });

      await markRead(req, res, next);

      expect(Notification.updateOne).toHaveBeenCalledWith(
        {
          _id: req.params.id,
          recipient: req.user._id,
        },
        {
          isRead: true,
        }
      );

      expect(res.json).toHaveBeenCalledWith({
        message: "Notification marked as read.",
      });

      expect(next).not.toHaveBeenCalled();
    });

    test("passes database errors to next", async () => {
      const error = new Error("Update failed");

      Notification.updateOne.mockRejectedValue(error);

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

      expect(res.json).toHaveBeenCalledWith({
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

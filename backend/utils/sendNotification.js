
const Notification = require("../models/Notification");
const logger = require("../config/logger");

const sendNotification = async (io, recipient, data) => {
  try {
    if (!recipient) return null;

    const recipientId = recipient._id || recipient;

    const notification = await Notification.create({
      recipient: recipientId,
      title: data.title,
      message: data.message,
      type: data.type,
      relatedTask: data.relatedTask || null,
      relatedGroup: data.relatedGroup || null,
      relatedProject: data.relatedProject || null,
    });

    const result = notification.toObject();

    // Send real-time notification when recipient details are available.
    if (io && recipient.employeeId) {
      const role = String(recipient.accountRole || "").toLowerCase();

      const room =
        role === "manager"
          ? "managers"
          : `employee:${recipient.employeeId}`;

      io.to(room).emit("notification:new", result);
    }

    logger.info("Notification created", {
      recipient: String(recipientId),
      type: data.type,
      id: String(notification._id),
    });

    return result;
  } catch (error) {
    logger.error("Notification creation failed", {
      message: error.message,
    });

    throw error;
  }
};

const notifyAllEmployees = async (io, employees, data) => {
  if (!Array.isArray(employees) || employees.length === 0) {
    return [];
  }

  return Promise.all(
    employees.map((employee) =>
      sendNotification(io, employee, data)
    )
  );
};

const notifyAllManagers = async (io, managers, data) => {
  if (!Array.isArray(managers) || managers.length === 0) {
    return [];
  }

  return Promise.all(
    managers.map((manager) =>
      sendNotification(io, manager, data)
    )
  );
};

module.exports = {
  sendNotification,
  notifyAllEmployees,
  notifyAllManagers,
};

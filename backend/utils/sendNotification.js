
const Notification = require("../models/Notification");
const logger = require("../config/logger");

// Create and send one notification
const sendNotification = async (io, recipient, data) => {
  try {
    if (!recipient || !data) {
      logger.warn("Notification skipped: recipient or data is missing.");
      return null;
    }

    const recipientId = recipient._id || recipient;

    if (!recipientId) {
      logger.warn("Notification skipped: recipient ID is missing.");
      return null;
    }

    const notificationData = {
      recipient: recipientId,
      title: data.title || "Notification",
      message: data.message || "",
      type: data.type || "general",
      relatedTask: data.relatedTask || null,
    };

    if (data.relatedGroup !== undefined) {
      notificationData.relatedGroup = data.relatedGroup;
    }

    if (data.relatedProject !== undefined) {
      notificationData.relatedProject = data.relatedProject;
    }

    // Save notification in MongoDB
    const notification = await Notification.create(notificationData);

    const savedNotification = notification.toObject();

    // Send real-time notification through Socket.IO
    if (io && typeof io.to === "function") {
      const accountRole = String(
        recipient.accountRole || ""
      ).toLowerCase();

      if (accountRole === "manager") {
        // Send to connected manager sockets in the managers room
        io.to("managers").emit(
          "notification:new",
          savedNotification
        );

        // Also send to the manager's individual room
        if (recipient.employeeId) {
          io.to(`employee:${recipient.employeeId}`).emit(
            "notification:new",
            savedNotification
          );
        }
      } else if (recipient.employeeId) {
        // Send to the specific employee
        io.to(`employee:${recipient.employeeId}`).emit(
          "notification:new",
          savedNotification
        );
      }
    }

    logger.info(
      `Notification created successfully for recipient ${recipientId}`
    );

    return savedNotification;
  } catch (error) {
    logger.error(`Notification creation failed: ${error.message}`);
    throw error;
  }
};


// Send notification to multiple employees
const notifyAllEmployees = async (io, employees, data) => {
  try {
    if (!Array.isArray(employees) || employees.length === 0) {
      logger.warn("No employees found to receive notifications.");
      return [];
    }

    const results = await Promise.all(
      employees.map((employee) =>
        sendNotification(io, employee, data)
      )
    );

    return results.filter(Boolean);
  } catch (error) {
    logger.error(
      `Failed to notify all employees: ${error.message}`
    );
    throw error;
  }
};


// Send notification to all managers
const notifyAllManagers = async (io, managers, data) => {
  try {
    if (!Array.isArray(managers) || managers.length === 0) {
      logger.warn("No managers found to receive notifications.");
      return [];
    }

    const results = await Promise.all(
      managers.map((manager) =>
        sendNotification(io, manager, data)
      )
    );

    logger.info(
      `Manager notifications processed: ${results.filter(Boolean).length}`
    );

    return results.filter(Boolean);
  } catch (error) {
    logger.error(
      `Failed to notify all managers: ${error.message}`
    );
    throw error;
  }
};


module.exports = {
  sendNotification,
  notifyAllEmployees,
  notifyAllManagers,
};

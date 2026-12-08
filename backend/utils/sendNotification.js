const Notification = require("../models/Notification");
const logger = require("../config/logger");

const sendNotification = async (io, recipient, data) => {
  if (!recipient) return null;

  const notification = await Notification.create({
    recipient: recipient._id,
    title: data.title,
    message: data.message,
    type: data.type,
    relatedTask: data.relatedTask || null,
  });

  const result = notification.toObject();

  const role = String(recipient.accountRole).toLowerCase();
  const room =
    role === "manager" ? "managers" : `employee:${recipient.employeeId}`;

  io?.to(room).emit("notification:new", result);

  logger.debug("Notification sent", {
    room,
    type: data.type,
    id: String(notification._id),
  });

  return result;
};

// parallel: all employees get it at the same time
const notifyAllEmployees = async (io, employees, data) => {
  await Promise.all(
    employees.map((employee) => sendNotification(io, employee, data))
  );
};

const notifyAllManagers = async (io, managers, data) => {
  await Promise.all(
    managers.map((manager) => sendNotification(io, manager, data))
  );
};

module.exports = {
  sendNotification,
  notifyAllEmployees,
  notifyAllManagers,
};
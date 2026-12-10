
jest.mock("../../models/Notification", () => ({
  create: jest.fn(),
}));

jest.mock("../../config/logger", () => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));
const Notification = require("../../models/Notification");

const {
  sendNotification,
  notifyAllEmployees,
  notifyAllManagers,
} = require("../../utils/sendNotification");

describe("sendNotification utility", () => {
  const io = {
    to: jest.fn().mockReturnThis(),
    emit: jest.fn(),
  };

  const employee = {
    _id: "employee-db-1",
    employeeId: "EMP001",
    accountRole: "employee",
  };

  const manager = {
    _id: "manager-db-1",
    employeeId: "manager001",
    accountRole: "manager",
  };

  const data = {
    title: "New Task",
    message: "A new task has been assigned.",
    type: "task_assigned",
    relatedTask: "task-1",
  };

  beforeEach(() => {
    jest.clearAllMocks();

    Notification.create.mockImplementation(async (payload) => ({
      _id: "notification-1",
      ...payload,
      toObject() {
        return { ...this };
      },
    }));
  });

  test("sends notification to an employee", async () => {
    const result = await sendNotification(io, employee, data);

    expect(Notification.create).toHaveBeenCalledWith({
      recipient: employee._id,
      title: data.title,
      message: data.message,
      type: data.type,
      relatedTask: data.relatedTask,
    });

    expect(io.to).toHaveBeenCalledWith("employee:EMP001");
    expect(io.emit).toHaveBeenCalledWith(
      "notification:new",
      expect.objectContaining({
        title: data.title,
        message: data.message,
        type: data.type,
      })
    );

    expect(result).toEqual(
      expect.objectContaining({
        recipient: employee._id,
        title: data.title,
        type: data.type,
      })
    );
  });

  test("sends notification to managers room", async () => {
    await sendNotification(io, manager, data);

    expect(io.to).toHaveBeenCalledWith("managers");
    expect(io.emit).toHaveBeenCalledWith(
      "notification:new",
      expect.any(Object)
    );
  });

  test("returns null when recipient is missing", async () => {
    const result = await sendNotification(io, null, data);

    expect(result).toBeNull();
    expect(Notification.create).not.toHaveBeenCalled();
  });

  test("uses null when relatedTask is missing", async () => {
    await sendNotification(io, employee, {
      title: "Hello",
      message: "Test message",
      type: "general",
    });

    expect(Notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        relatedTask: null,
      })
    );
  });

  test("works when socket io is unavailable", async () => {
    const result = await sendNotification(null, employee, data);

    expect(result).toBeTruthy();
    expect(Notification.create).toHaveBeenCalled();
  });

  test("notifies all employees", async () => {
    const employees = [
      employee,
      {
        _id: "employee-db-2",
        employeeId: "EMP002",
        accountRole: "employee",
      },
    ];

    await notifyAllEmployees(io, employees, data);

    expect(Notification.create).toHaveBeenCalledTimes(2);
    expect(io.emit).toHaveBeenCalledTimes(2);
  });

  test("notifies all managers", async () => {
    const managers = [
      manager,
      {
        _id: "manager-db-2",
        employeeId: "manager002",
        accountRole: "manager",
      },
    ];

    await notifyAllManagers(io, managers, data);

    expect(Notification.create).toHaveBeenCalledTimes(2);
    expect(io.emit).toHaveBeenCalledTimes(2);
  });

  test("returns an error when database creation fails", async () => {
    Notification.create.mockRejectedValue(
      new Error("Database error")
    );

    await expect(
      sendNotification(io, employee, data)
    ).rejects.toThrow("Database error");
  });
});

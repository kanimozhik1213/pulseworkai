
const { mockReq, mockRes } = require("../helpers/http");

jest.mock("../../models/Task", () => ({
  find: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
  findOneAndUpdate: jest.fn(),
  exists: jest.fn(),
}));

jest.mock("../../models/Employee", () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findById: jest.fn(),
}));

jest.mock("../../models/TaskGroup", () => ({
  find: jest.fn(),
  findById: jest.fn(),
  exists: jest.fn(),
}));

jest.mock("../../utils/sendNotification", () => ({
  sendNotification: jest.fn().mockResolvedValue(null),
  notifyAllEmployees: jest.fn().mockResolvedValue(null),
  notifyAllManagers: jest.fn().mockResolvedValue(null),
}));

const Task = require("../../models/Task");
const Employee = require("../../models/Employee");
const TaskGroup = require("../../models/TaskGroup");
const notify = require("../../utils/sendNotification");
const controller = require("../../controller/taskController");

const select = (value) => ({
  select: jest.fn().mockReturnThis(),
  lean: jest.fn().mockResolvedValue(value),
});

const flushAsync = () =>
  new Promise((resolve) => setImmediate(resolve));

const employee = {
  _id: "e1",
  name: "Karthik",
  employeeId: "EMP001",
  accountRole: "employee",
};

const managerUser = {
  _id: "m1",
  name: "Boss",
  employeeId: "MGR1",
  accountRole: "manager",
};

const makeTask = (overrides = {}) => {
  const task = {
    _id: "t1",
    title: "Fix login bug",
    description: "",
    priority: "High",
    status: "todo",
    dueDate: "",
    tags: [],
    subtasks: [],
    assignedTo: null,
    save: jest.fn().mockResolvedValue(undefined),
    deleteOne: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };

  task.toObject = () => ({ ...task });
  return task;
};

beforeEach(() => {
  jest.clearAllMocks();

  // TaskGroup.find().select("_id") must resolve to an array.
  TaskGroup.find.mockReturnValue({
    select: jest.fn().mockResolvedValue([]),
  });

  notify.sendNotification.mockResolvedValue(null);
  notify.notifyAllEmployees.mockResolvedValue(null);
  notify.notifyAllManagers.mockResolvedValue(null);
});

/* ---------- getTasks ---------- */

describe("getTasks", () => {
  it("manager gets every task", async () => {
    Task.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([makeTask()]),
      }),
    });

    const res = mockRes();

    await controller.getTasks(
      mockReq({ user: managerUser }),
      res,
      jest.fn()
    );

    expect(Task.find).toHaveBeenCalledWith({});

    expect(res.json).toHaveBeenCalledWith({
      tasks: [
        expect.objectContaining({
          id: "t1",
          title: "Fix login bug",
        }),
      ],
    });
  });

  it("employee gets own tasks, shared team tasks and open todo tasks", async () => {
    Task.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([]),
      }),
    });

    await controller.getTasks(
      mockReq({ user: employee }),
      mockRes(),
      jest.fn()
    );

    expect(TaskGroup.find).toHaveBeenCalledWith({
      members: "e1",
    });

    expect(Task.find).toHaveBeenCalledWith({
      $or: [
        { assignedTo: "e1" },
        { assignedGroup: { $in: [] } },
        {
          assignedTo: null,
          assignedGroup: null,
          status: "todo",
        },
      ],
    });
  });
});

/* ---------- createTask ---------- */

describe("createTask", () => {
  it("rejects a title shorter than 3 characters", async () => {
    const res = mockRes();

    await controller.createTask(
      mockReq({
        user: managerUser,
        body: { title: "ab" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(400);

    expect(res.json).toHaveBeenCalledWith({
      message: "Task title must contain at least 3 characters.",
    });

    expect(Task.create).not.toHaveBeenCalled();
  });

  it("rejects an employee that does not exist", async () => {
    Employee.findOne.mockReturnValue(select(null));
    Employee.findById.mockReturnValue(select(employee));
    const res = mockRes();

    await controller.createTask(
      mockReq({
        user: managerUser,
        body: {
          title: "Valid title",
          assignedTo: "zzz",
        },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(400);

    expect(res.json).toHaveBeenCalledWith({
      message: "Selected employee not found.",
    });

    expect(Task.create).not.toHaveBeenCalled();
  });

  it("creates an assigned task and notifies only that employee", async () => {
    Employee.findOne.mockReturnValue(select(employee));

    Task.create.mockResolvedValue(
      makeTask({ assignedTo: "e1" })
    );

    const req = mockReq({
      user: managerUser,
      body: {
        title: "Fix login bug",
        assignedTo: "e1",
        priority: "High",
      },
    });

    const res = mockRes();

    await controller.createTask(req, res, jest.fn());
    await flushAsync();

    expect(Task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Fix login bug",
        assignedTo: "e1",
        createdBy: "m1",
      })
    );

    expect(req.io.to).toHaveBeenCalledWith("managers");

    expect(req.io.chain.to).toHaveBeenCalledWith(
      "employee:EMP001"
    );

    expect(req.io.emit).toHaveBeenCalledWith(
      "task:created",
      expect.objectContaining({ id: "t1" })
    );

    expect(notify.sendNotification).toHaveBeenCalledWith(
      req.io,
      employee,
      expect.objectContaining({
        type: "task_assigned",
        relatedTask: "t1",
      })
    );

    expect(notify.notifyAllEmployees).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it("creates an open task and notifies every employee", async () => {
    Task.create.mockResolvedValue(
      makeTask({ assignedTo: null })
    );

    Employee.find.mockReturnValue(select([employee]));

    const req = mockReq({
      user: managerUser,
      body: { title: "Open task here" },
    });

    const res = mockRes();

    await controller.createTask(req, res, jest.fn());
    await flushAsync();

    expect(req.io.chain.to).toHaveBeenCalledWith("team");

    expect(notify.notifyAllEmployees).toHaveBeenCalledWith(
      req.io,
      [employee],
      expect.objectContaining({ type: "task_open" })
    );

    expect(notify.sendNotification).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
  });

  it("falls back to Medium priority for an invalid value", async () => {
    Task.create.mockResolvedValue(makeTask());
    Employee.find.mockReturnValue(select([]));

    await controller.createTask(
      mockReq({
        user: managerUser,
        body: {
          title: "Some task",
          priority: "Urgent!!",
        },
      }),
      mockRes(),
      jest.fn()
    );

    expect(Task.create).toHaveBeenCalledWith(
      expect.objectContaining({ priority: "Medium" })
    );
  });

  it("still succeeds when a notification fails", async () => {
    Employee.findOne.mockReturnValue(select(employee));

    Task.create.mockResolvedValue(
      makeTask({ assignedTo: "e1" })
    );

    notify.sendNotification.mockRejectedValueOnce(
      new Error("boom")
    );

    const req = mockReq({
      user: managerUser,
      body: {
        title: "Fix login bug",
        assignedTo: "e1",
      },
    });

    const res = mockRes();

    await controller.createTask(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(201);
  });
});

/* ---------- updateTask ---------- */

describe("updateTask", () => {
  it("returns 404 for an unknown task", async () => {
    Task.findById.mockResolvedValue(null);

    const res = mockRes();

    await controller.updateTask(
      mockReq({
        user: managerUser,
        params: { id: "nope" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it("rejects a title shorter than 3 characters", async () => {
    const task = makeTask();

    Task.findById.mockResolvedValue(task);

    const res = mockRes();

    await controller.updateTask(
      mockReq({
        user: managerUser,
        params: { id: "t1" },
        body: { title: "x" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(400);
    expect(task.save).not.toHaveBeenCalled();
  });

  it("assigning an open task notifies the employee", async () => {
    const task = makeTask({ assignedTo: null });

    Task.findById.mockResolvedValue(task);
    Employee.findOne.mockReturnValue(select(employee));

    const req = mockReq({
      user: managerUser,
      params: { id: "t1" },
      body: { assignedTo: "e1" },
    });

    const res = mockRes();

    await controller.updateTask(req, res, jest.fn());
    await flushAsync();

    expect(task.assignedTo).toBe("e1");
    expect(task.save).toHaveBeenCalled();

    expect(req.io.emit).toHaveBeenCalledWith(
      "task:taken",
      {
        id: "t1",
        assigneeId: "e1",
      }
    );

    expect(notify.sendNotification).toHaveBeenCalledWith(
      req.io,
      employee,
      expect.objectContaining({
        type: "task_assigned",
      })
    );
  });
});

/* ---------- deleteTask ---------- */

describe("deleteTask", () => {
  it("returns 404 for an unknown task", async () => {
    Task.findById.mockResolvedValue(null);

    const res = mockRes();

    await controller.deleteTask(
      mockReq({
        user: managerUser,
        params: { id: "nope" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(404);
  });

  it("deletes, tells everyone and notifies the assignee", async () => {
    const task = makeTask({ assignedTo: "e1" });

    Task.findById.mockResolvedValue(task);
    Employee.findById.mockReturnValue(select(employee));

    const req = mockReq({
      user: managerUser,
      params: { id: "t1" },
    });

    const res = mockRes();

    await controller.deleteTask(req, res, jest.fn());
    await flushAsync();

    expect(task.deleteOne).toHaveBeenCalled();

    expect(req.io.to).toHaveBeenCalledWith("team");

    expect(req.io.emit).toHaveBeenCalledWith(
      "task:deleted",
      { id: "t1" }
    );

    expect(notify.sendNotification).toHaveBeenCalledWith(
      req.io,
      employee,
      expect.objectContaining({
        type: "task_deleted",
      })
    );

    expect(res.json).toHaveBeenCalledWith({
      message: "Task deleted.",
    });
  });
});

/* ---------- updateTaskStatus ---------- */

describe("updateTaskStatus", () => {
  it("rejects an invalid status", async () => {
    const res = mockRes();

    await controller.updateTaskStatus(
      mockReq({
        user: managerUser,
        params: { id: "t1" },
        body: { status: "nope" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(400);

    expect(res.json).toHaveBeenCalledWith({
      message:
        "Use Submit for Approval / Approve to complete a task.",
    });
  });

  it("blocks an employee from updating someone else's task", async () => {
    Task.findById.mockResolvedValue(
      makeTask({ assignedTo: "e1" })
    );

    const res = mockRes();

    await controller.updateTaskStatus(
      mockReq({
        user: { ...employee, _id: "e9" },
        params: { id: "t1" },
        body: { status: "inprogress" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(403);

    expect(res.json).toHaveBeenCalledWith({
      message:
        "You can only update your own tasks or shared team tasks.",
    });
  });

  it("does nothing when the status is the same", async () => {
    const task = makeTask({
      assignedTo: "e1",
      status: "todo",
    });

    Task.findById.mockResolvedValue(task);

    await controller.updateTaskStatus(
      mockReq({
        user: employee,
        params: { id: "t1" },
        body: { status: "todo" },
      }),
      mockRes(),
      jest.fn()
    );

    expect(task.save).not.toHaveBeenCalled();
  });

  it("does not allow an employee to complete a task directly", async () => {
    const task = makeTask({
      assignedTo: "e1",
      status: "inprogress",
    });

    Task.findById.mockResolvedValue(task);

    const res = mockRes();

    await controller.updateTaskStatus(
      mockReq({
        user: employee,
        params: { id: "t1" },
        body: { status: "done" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(400);
    expect(task.status).toBe("inprogress");
    expect(task.save).not.toHaveBeenCalled();
  });

  it("manager moves a task and the employee is notified", async () => {
    const task = makeTask({
      assignedTo: "e1",
      status: "todo",
    });

    Task.findById.mockResolvedValue(task);
    Employee.findById.mockReturnValue(select(employee));

    const req = mockReq({
      user: managerUser,
      params: { id: "t1" },
      body: { status: "inprogress" },
    });

    await controller.updateTaskStatus(req, mockRes(), jest.fn());
    await flushAsync();

    expect(task.status).toBe("inprogress");

    expect(notify.sendNotification).toHaveBeenCalledWith(
      req.io,
      employee,
      expect.objectContaining({
        type: "task_status",
        message: expect.stringContaining("In Progress"),
      })
    );

    expect(notify.notifyAllManagers).not.toHaveBeenCalled();
  });
});

/* ---------- toggleSubtask ---------- */

describe("toggleSubtask", () => {
  const withSubtasks = () => {
    const subtasks = [
      { _id: "s1", text: "Write tests", done: false },
    ];

    subtasks.id = (id) =>
      subtasks.find((s) => String(s._id) === id);

    return subtasks;
  };

  it("owner can tick a subtask", async () => {
    const subtasks = withSubtasks();

    const task = makeTask({
      assignedTo: "e1",
      subtasks,
    });

    Task.findById.mockResolvedValue(task);
    Employee.findById.mockReturnValue(select(employee));

    await controller.toggleSubtask(
      mockReq({
        user: employee,
        params: { id: "t1", subId: "s1" },
      }),
      mockRes(),
      jest.fn()
    );

    expect(subtasks[0].done).toBe(true);
    expect(task.save).toHaveBeenCalled();
  });

  it("returns 404 for an unknown subtask", async () => {
    const task = makeTask({
      assignedTo: "e1",
      subtasks: withSubtasks(),
    });

    Task.findById.mockResolvedValue(task);

    const res = mockRes();

    await controller.toggleSubtask(
      mockReq({
        user: employee,
        params: { id: "t1", subId: "zzz" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(404);

    expect(res.json).toHaveBeenCalledWith({
      message: "Subtask not found.",
    });
  });

  it("blocks another employee", async () => {
    Task.findById.mockResolvedValue(
      makeTask({
        assignedTo: "e1",
        subtasks: withSubtasks(),
      })
    );

    const res = mockRes();

    await controller.toggleSubtask(
      mockReq({
        user: { ...employee, _id: "e9" },
        params: { id: "t1", subId: "s1" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(403);
  });
});

/* ---------- claimTask ---------- */

describe("claimTask", () => {
  it("managers cannot take open tasks", async () => {
    const res = mockRes();

    await controller.claimTask(
      mockReq({
        user: managerUser,
        params: { id: "t1" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(403);

    expect(res.json).toHaveBeenCalledWith({
      message: "Only employees can take open tasks.",
    });

    expect(Task.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("employee takes an open task", async () => {
    const managers = [
      {
        _id: "m1",
        employeeId: "MGR1",
        accountRole: "manager",
      },
    ];

    Task.findOneAndUpdate.mockResolvedValue(
      makeTask({ assignedTo: "e1" })
    );

    Employee.find.mockReturnValue(select(managers));

    const req = mockReq({
      user: employee,
      params: { id: "t1" },
    });

    const res = mockRes();

    await controller.claimTask(req, res, jest.fn());
    await flushAsync();

    expect(Task.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: "t1",
        assignedTo: null,
        assignedGroup: null,
        status: "todo",
      },
      {
        assignedTo: "e1",
      },
      {
        new: true,
      }
    );

    expect(req.io.emit).toHaveBeenCalledWith(
      "task:taken",
      {
        id: "t1",
        assigneeId: "e1",
      }
    );

    expect(notify.notifyAllManagers).toHaveBeenCalledWith(
      req.io,
      managers,
      expect.objectContaining({
        type: "task_claimed",
      })
    );

    expect(res.json).toHaveBeenCalledWith({
      task: expect.objectContaining({
        id: "t1",
        assignedTo: "e1",
      }),
    });
  });

  it("returns 409 when someone else took it first", async () => {
    Task.findOneAndUpdate.mockResolvedValue(null);
    Task.exists.mockResolvedValue(true);

    const res = mockRes();

    await controller.claimTask(
      mockReq({
        user: employee,
        params: { id: "t1" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(409);

    expect(res.json).toHaveBeenCalledWith({
      message: "This task was already taken or belongs to a team.",
    });
  });

  it("returns 404 when the task does not exist", async () => {
    Task.findOneAndUpdate.mockResolvedValue(null);
    Task.exists.mockResolvedValue(false);

    const res = mockRes();

    await controller.claimTask(
      mockReq({
        user: employee,
        params: { id: "gone" },
      }),
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(404);

    expect(res.json).toHaveBeenCalledWith({
      message: "Task not found.",
    });
  });
});

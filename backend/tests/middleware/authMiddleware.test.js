
const { mockRes } = require("../helpers/http");

jest.mock("jsonwebtoken", () => ({
  verify: jest.fn(),
}));

jest.mock("../../models/Employee", () => ({
  findById: jest.fn(),
}));

const jwt = require("jsonwebtoken");
const Employee = require("../../models/Employee");

const {
  protect,
  managerOnly,
  selfOrManager,
} = require("../../middleware/authMiddleware");

const select = (value) => ({
  select: jest.fn().mockReturnThis(),
  lean: jest.fn().mockResolvedValue(value),
});

const manager = {
  _id: "m1",
  name: "Boss",
  accountRole: "manager",
};

const employee = {
  _id: "e1",
  name: "Karthik",
  accountRole: "employee",
};

beforeAll(() => {
  process.env.JWT_SECRET = "test-secret";
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("protect", () => {
  it("rejects a request without any cookie", async () => {
    const res = mockRes();
    const next = jest.fn();

    await protect({ cookies: {} }, res, next);

    expect(res.status).toHaveBeenCalledWith(401);

    expect(res.json).toHaveBeenCalledWith({
      message: "Not authorized. Please login.",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("works when req.cookies is undefined", async () => {
    const res = mockRes();

    await protect({}, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(401);
  });

  it("rejects manager and employee cookies together", async () => {
    const res = mockRes();
    const next = jest.fn();

    await protect(
      {
        cookies: {
          managerToken: "a",
          employeeToken: "b",
        },
      },
      res,
      next
    );

    expect(res.status).toHaveBeenCalledWith(401);

    expect(res.json).toHaveBeenCalledWith({
      message:
        "Invalid authentication state. Please login again.",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("rejects an invalid or expired token", async () => {
    jwt.verify.mockImplementation(() => {
      throw new Error("jwt expired");
    });

    const res = mockRes();
    const next = jest.fn();

    await protect(
      {
        cookies: { managerToken: "bad" },
      },
      res,
      next
    );

    expect(res.status).toHaveBeenCalledWith(401);

    expect(res.json).toHaveBeenCalledWith({
      message: "Invalid or expired authentication.",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("rejects when the account no longer exists", async () => {
    jwt.verify.mockReturnValue({ id: "gone" });

    Employee.findById.mockReturnValue(select(null));

    const res = mockRes();

    await protect(
      {
        cookies: { employeeToken: "t" },
      },
      res,
      jest.fn()
    );

    expect(res.status).toHaveBeenCalledWith(401);

    expect(res.json).toHaveBeenCalledWith({
      message: "Account not found.",
    });
  });

  it("blocks an employee account that uses the manager cookie", async () => {
    jwt.verify.mockReturnValue({ id: "e1" });

    Employee.findById.mockReturnValue(select(employee));

    const res = mockRes();
    const next = jest.fn();

    await protect(
      {
        cookies: { managerToken: "t" },
      },
      res,
      next
    );

    expect(res.status).toHaveBeenCalledWith(403);

    expect(res.json).toHaveBeenCalledWith({
      message: "Employee cookie required.",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("blocks a manager account that uses the employee cookie", async () => {
    jwt.verify.mockReturnValue({ id: "m1" });

    Employee.findById.mockReturnValue(select(manager));

    const res = mockRes();
    const next = jest.fn();

    await protect(
      {
        cookies: { employeeToken: "t" },
      },
      res,
      next
    );

    expect(res.status).toHaveBeenCalledWith(403);

    expect(res.json).toHaveBeenCalledWith({
      message: "Manager cookie required.",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("lets a valid manager through and sets req.user", async () => {
    jwt.verify.mockReturnValue({ id: "m1" });

    Employee.findById.mockReturnValue(select(manager));

    const req = {
      cookies: { managerToken: "mgr-token" },
    };

    const next = jest.fn();

    await protect(req, mockRes(), next);

    expect(jwt.verify).toHaveBeenCalledWith(
      "mgr-token",
      "test-secret",
      {
        issuer: "pulseworks-api",
        audience: "pulseworks-client",
      }
    );

    expect(req.user).toBe(manager);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("lets a valid employee through and sets req.user", async () => {
    jwt.verify.mockReturnValue({ id: "e1" });

    Employee.findById.mockReturnValue(select(employee));

    const req = {
      cookies: { employeeToken: "emp-token" },
    };

    const next = jest.fn();

    await protect(req, mockRes(), next);

    expect(req.user).toBe(employee);
    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe("managerOnly", () => {
  it("allows a manager", () => {
    const next = jest.fn();

    managerOnly(
      { user: manager },
      mockRes(),
      next
    );

    expect(next).toHaveBeenCalled();
  });

  it("blocks an employee", () => {
    const res = mockRes();
    const next = jest.fn();

    managerOnly(
      { user: employee },
      res,
      next
    );

    expect(res.status).toHaveBeenCalledWith(403);

    expect(res.json).toHaveBeenCalledWith({
      message: "Manager access required.",
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("blocks a request without a user", () => {
    const res = mockRes();

    managerOnly({}, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(403);
  });
});

describe("selfOrManager", () => {
  it("allows a manager to open any account", () => {
    const next = jest.fn();

    selfOrManager(
      {
        user: manager,
        params: { id: "e9" },
      },
      mockRes(),
      next
    );

    expect(next).toHaveBeenCalled();
  });

  it("allows an employee to open their own account", () => {
    const next = jest.fn();

    selfOrManager(
      {
        user: employee,
        params: { id: "e1" },
      },
      mockRes(),
      next
    );

    expect(next).toHaveBeenCalled();
  });

  it("blocks an employee from opening another account", () => {
    const res = mockRes();
    const next = jest.fn();

    selfOrManager(
      {
        user: employee,
        params: { id: "e2" },
      },
      res,
      next
    );

    expect(res.status).toHaveBeenCalledWith(403);

    expect(res.json).toHaveBeenCalledWith({
      message: "Access denied.",
    });

    expect(next).not.toHaveBeenCalled();
  });
});

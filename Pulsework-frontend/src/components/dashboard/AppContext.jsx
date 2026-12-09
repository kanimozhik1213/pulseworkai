import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";

import { io } from "socket.io-client";
import { uid, STATUS_LABEL, getAssigneeId } from "./data";
import api from "../../config/api";

const Ctx = createContext(null);

const ACT_KEY = "pulseworks_activity_v6";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MANAGER_EMPLOYEE_ID = "manager001";

const API_BASE = String(api.defaults.baseURL || "").replace(/\/api\/?$/, "");

const read = (store, key, fallback) => {
  try {
    const saved = store.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
};

const write = (store, key, value) => {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors.
  }
};

const formatEmployee = (e) => ({
  id: e._id || e.id,
  name: e.name,
  employeeId: e.employeeId,
  role: e.role,
  accountRole: e.accountRole || "employee",
  skills: e.skills || [],
  profileImage: {
    url: e.profileImage?.url || "",
    publicId: e.profileImage?.publicId || "",
  },
  createdAt: e.createdAt,
});

const formatTask = (task) => {
  if (!task) return null;

  const assignedEmployee =
    task.assignedTo && typeof task.assignedTo === "object"
      ? task.assignedTo
      : null;

  return {
    ...task,
    id: task._id || task.id,
    assignedTo: assignedEmployee
      ? assignedEmployee._id || assignedEmployee.id
      : task.assignedTo || null,
    assignedToName: assignedEmployee?.name || task.assignedToName || "",
    assignedToEmployeeId:
      assignedEmployee?.employeeId || task.assignedToEmployeeId || "",
    correctionMessage: task.correctionMessage || "",
    subtasks: (task.subtasks || []).map((subtask) => ({
      ...subtask,
      id: subtask.id || subtask._id || uid(),
    })),
  };
};

const apiMessage = (error, fallback) =>
  error.response?.data?.message ||
  (error.request
    ? "Cannot reach the server. Check that the backend is running."
    : fallback);

const parseSkills = (skills) =>
  Array.isArray(skills)
    ? skills
    : String(skills || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

const mergeTask = (previous, incoming) => {
  const task = formatTask(incoming);
  if (!task?.id) return previous;

  const exists = previous.some((item) => item.id === task.id);

  return exists
    ? previous.map((item) => (item.id === task.id ? task : item))
    : [task, ...previous];
};

export function AppProvider({ children }) {
  const [allEmployees, setAllEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [employeesError, setEmployeesError] = useState("");

  const [allTasks, setAllTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState("");

  const [allActivity, setAllActivity] = useState(() =>
    read(localStorage, ACT_KEY, [])
  );

  const [session, setSession] = useState({
    role: null,
    meId: null,
  });

  const [authLoading, setAuthLoading] = useState(true);
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    write(localStorage, ACT_KEY, allActivity);
  }, [allActivity]);

  const rawMe = allEmployees.find((e) => e.id === session.meId) || null;

  const role =
    session.role === "manager" && rawMe?.accountRole === "manager"
      ? "manager"
      : session.role === "employee" &&
          rawMe &&
          rawMe.accountRole !== "manager"
        ? "employee"
        : null;

  const me = rawMe;

  /* =====================================================
     LOAD EMPLOYEES
  ===================================================== */

  const loadEmployees = useCallback(async () => {
    if (!session.meId || !session.role) {
      setAllEmployees([]);
      setEmployeesLoading(false);
      return;
    }

    setEmployeesLoading(true);

    try {
      let employeeList = [];

      if (session.role === "manager") {
        const response = await api.get("/employees");
        employeeList = response.data.employees || response.data;
      } else {
        const response = await api.get(`/employees/${session.meId}`);
        employeeList = [response.data.employee || response.data];
      }

      setAllEmployees(
        (Array.isArray(employeeList) ? employeeList : [])
          .filter(Boolean)
          .map(formatEmployee)
      );

      setEmployeesError("");
    } catch (error) {
      setEmployeesError(apiMessage(error, "Unable to load employees."));
    } finally {
      setEmployeesLoading(false);
    }
  }, [session.role, session.meId]);

  /* =====================================================
     LOAD TASKS (silent = refresh without loading flicker)
  ===================================================== */

  const loadTasks = useCallback(
    async (silent = false) => {
      if (!session.meId || !session.role) {
        setAllTasks([]);
        setTasksLoading(false);
        return;
      }

      if (!silent) setTasksLoading(true);

      try {
        const response = await api.get("/tasks");

        const taskList =
          response.data.tasks ||
          (Array.isArray(response.data) ? response.data : []);

        setAllTasks(taskList.map(formatTask).filter(Boolean));
        setTasksError("");
      } catch (error) {
        setTasksError(apiMessage(error, "Unable to load tasks."));
      } finally {
        if (!silent) setTasksLoading(false);
      }
    },
    [session.role, session.meId]
  );

  /* =====================================================
     AUTO REFRESH TASKS (fallback if a socket event is missed)
  ===================================================== */

  useEffect(() => {
    if (authLoading || !session.meId || !session.role) return undefined;

    const tick = () => {
      if (!document.hidden) loadTasks(true);
    };

    const id = setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);

    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [authLoading, session.meId, session.role, loadTasks]);

  /* =====================================================
     RESTORE LOGIN FROM HTTPONLY COOKIE
  ===================================================== */

  useEffect(() => {
    let active = true;

    const checkSession = async () => {
      try {
        const response = await api.get("/employees/me");

        const employeeData = response.data.employee || response.data;

        if (!employeeData || (!employeeData._id && !employeeData.id)) {
          throw new Error("Invalid employee session.");
        }

        const employee = formatEmployee(employeeData);

        if (!active) return;

        setAllEmployees([employee]);

        setSession({
          role: employee.accountRole === "manager" ? "manager" : "employee",
          meId: employee.id,
        });
      } catch {
        if (!active) return;

        setSession({ role: null, meId: null });
        setAllEmployees([]);
        setAllTasks([]);
      } finally {
        if (active) setAuthLoading(false);
      }
    };

    checkSession();

    return () => {
      active = false;
    };
  }, []);

  /* =====================================================
     LOAD DATA AFTER LOGIN
  ===================================================== */

  useEffect(() => {
    if (authLoading) return;

    if (!session.meId || !session.role) {
      setAllEmployees([]);
      setAllTasks([]);
      setEmployeesLoading(false);
      setTasksLoading(false);
      return;
    }

    loadEmployees();
    loadTasks();
  }, [authLoading, session.role, session.meId, loadEmployees, loadTasks]);

  /* =====================================================
     SOCKET.IO: LIVE TASK UPDATES (no refresh needed)
  ===================================================== */

  useEffect(() => {
    if (authLoading || !session.meId || !session.role) {
      setSocket(null);
      return;
    }

    const connection = io(API_BASE, {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });

    setSocket(connection);

    const upsert = (incoming) => {
      const task = formatTask(incoming);
      if (!task?.id) return;
      setAllTasks((previous) => mergeTask(previous, task));
    };

    const handleDeleted = (payload) => {
      const deletedId = String(payload?.id || payload?._id || "");
      if (!deletedId) return;
      setAllTasks((previous) =>
        previous.filter((task) => task.id !== deletedId)
      );
    };

    const handleTaken = (payload) => {
      const taskId = String(payload?.id || "");
      const assigneeId = String(payload?.assigneeId || "");

      if (!taskId || String(session.meId) === assigneeId) return;

      if (session.role === "employee") {
        setAllTasks((previous) =>
          previous.filter((task) => task.id !== taskId)
        );
      }
    };

    // safety net: every notification also refreshes tasks silently
    const handleNotification = () => loadTasks(true);

    connection.on("task:created", upsert);
    connection.on("task:updated", upsert);
    connection.on("task:deleted", handleDeleted);
    connection.on("task:taken", handleTaken);
    connection.on("notification:new", handleNotification);
    connection.on("connect", () => loadTasks(true));
    connection.on("connect_error", (error) => {
      console.error("Socket connection failed:", error.message);
    });

    return () => {
      connection.off("task:created", upsert);
      connection.off("task:updated", upsert);
      connection.off("task:deleted", handleDeleted);
      connection.off("task:taken", handleTaken);
      connection.off("notification:new", handleNotification);
      connection.disconnect();
      setSocket(null);
    };
  }, [authLoading, session.meId, session.role, loadTasks]);

  /* =====================================================
     ROLE-BASED DATA
  ===================================================== */

  const employees =
    role === "manager"
      ? allEmployees
      : role === "employee" && me
        ? [me]
        : [];

  const tasks =
    role === "manager"
      ? allTasks
      : role === "employee"
        ? allTasks.filter(
            (task) =>
              getAssigneeId(task) === rawMe?.id ||
              (!getAssigneeId(task) && task.status === "todo")
          )
        : [];

  const visibleTasks = tasks;

  const activity =
    role === "manager"
      ? allActivity
      : role === "employee"
        ? allActivity.filter((item) => item.forId === rawMe?.id)
        : [];

  const nameOf = (id) =>
    allEmployees.find((employee) => employee.id === id)?.name ?? "Unassigned";

  const log = (text, forId = null) => {
    setAllActivity((previous) =>
      [
        {
          id: uid(),
          text,
          time: new Date().toISOString(),
          forId,
        },
        ...previous,
      ].slice(0, 50)
    );
  };

  /* =====================================================
     MANAGER LOGIN
  ===================================================== */

  const loginManager = async (password) => {
    const pw = String(password || "");

    if (!pw) {
      return { success: false, message: "Enter your Manager password." };
    }

    try {
      const response = await api.post("/employees/login", {
        employeeId: MANAGER_EMPLOYEE_ID,
        password: pw,
      });

      const employeeData = response.data.employee;

      if (!employeeData) {
        return {
          success: false,
          message: "Backend did not return employee details.",
        };
      }

      const manager = formatEmployee(employeeData);

      if (manager.accountRole !== "manager") {
        await api.post("/employees/logout");

        return {
          success: false,
          message: "This account does not have Manager permission.",
        };
      }

      setAllEmployees((previous) =>
        previous.some((employee) => employee.id === manager.id)
          ? previous.map((employee) =>
              employee.id === manager.id ? manager : employee
            )
          : [...previous, manager]
      );

      setSession({ role: "manager", meId: manager.id });

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Manager login failed. Check your password."),
      };
    }
  };

  /* =====================================================
     EMPLOYEE LOGIN
  ===================================================== */

  const loginEmployee = async (employeeId, password) => {
    const id = String(employeeId || "").trim();
    const pw = String(password || "");

    if (!id || !pw) {
      return {
        success: false,
        message: "Enter your Employee ID and password.",
      };
    }

    try {
      const response = await api.post("/employees/login", {
        employeeId: id,
        password: pw,
      });

      const employeeData = response.data.employee;

      if (!employeeData) {
        return {
          success: false,
          message: "Backend did not return employee details.",
        };
      }

      const employee = formatEmployee(employeeData);

      if (employee.accountRole === "manager") {
        await api.post("/employees/logout");

        return {
          success: false,
          message: "Please use Manager login for this account.",
        };
      }

      setAllEmployees((previous) =>
        previous.some((item) => item.id === employee.id)
          ? previous.map((item) => (item.id === employee.id ? employee : item))
          : [...previous, employee]
      );

      setSession({ role: "employee", meId: employee.id });

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Invalid Employee ID or password."),
      };
    }
  };
  /* =====================================================
     UNIFIED LOGIN (manager or employee, decided by account)
  ===================================================== */

  const login = async (employeeId, password) => {
    const id = String(employeeId || "").trim();
    const pw = String(password || "");

    if (!id || !pw) {
      return {
        success: false,
        message: "Enter your Employee ID and password.",
      };
    }

    try {
      const response = await api.post("/employees/login", {
        employeeId: id,
        password: pw,
      });

      const employeeData = response.data.employee;

      if (!employeeData) {
        return {
          success: false,
          message: "Backend did not return employee details.",
        };
      }

      const user = formatEmployee(employeeData);
      const userRole = user.accountRole === "manager" ? "manager" : "employee";

      setAllEmployees((previous) =>
        previous.some((item) => item.id === user.id)
          ? previous.map((item) => (item.id === user.id ? user : item))
          : [...previous, user]
      );

      setSession({ role: userRole, meId: user.id });

      return { success: true, role: userRole };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Invalid Employee ID or password."),
      };
    }
  };
  /* =====================================================
     LOGOUT
  ===================================================== */

  const logout = async () => {
    try {
      await api.post("/employees/logout");
    } catch (error) {
      console.error("Logout request failed:", error);
    } finally {
      setSession({ role: null, meId: null });
      setAllEmployees([]);
      setAllTasks([]);
      setAllActivity([]);
    }
  };

  /* =====================================================
     ADD EMPLOYEE
  ===================================================== */

  const addEmployee = async (data) => {
    if (role !== "manager") {
      return { success: false, message: "Only the manager can add employees." };
    }

    const name = String(data.name || "").trim();
    const employeeId = String(data.employeeId || "").trim();
    const password = String(data.password || "");
    const designation = String(data.role || "").trim();

    if (!name || !employeeId || !designation || !password) {
      return { success: false, message: "Fill in all required fields." };
    }

    if (password.length < 6) {
      return {
        success: false,
        message: "Password must contain at least 6 characters.",
      };
    }

    try {
      const response = await api.post("/employees", {
        name,
        employeeId,
        role: designation,
        skills: parseSkills(data.skills),
        password,
      });

      const saved = formatEmployee(response.data.employee || response.data);

      setAllEmployees((previous) => [...previous, saved]);

      log(`${name} joined the team as ${designation}`);

      return { success: true, employee: saved };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to create employee."),
      };
    }
  };

  /* =====================================================
     UPDATE EMPLOYEE
  ===================================================== */

  const updateEmployee = async (id, data) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can update employee details.",
      };
    }

    const name = String(data.name || "").trim();
    const employeeId = String(data.employeeId || "").trim();
    const designation = String(data.role || "").trim();

    if (!name || !employeeId || !designation) {
      return {
        success: false,
        message: "Name, Employee ID and Role are required.",
      };
    }

    try {
      const existingEmployee = allEmployees.find(
        (employee) => employee.id === id
      );

      if (!existingEmployee) {
        return { success: false, message: "Employee not found." };
      }

      const updatedData = {
        name,
        employeeId,
        role: designation,
        skills: parseSkills(data.skills),
      };

      const response = await api.put(`/employees/${id}`, updatedData);

      const updatedEmployee = formatEmployee(
        response.data.employee || { ...existingEmployee, ...updatedData }
      );

      setAllEmployees((previous) =>
        previous.map((employee) =>
          employee.id === id ? updatedEmployee : employee
        )
      );

      log(`${name}'s employee details were updated`);

      return {
        success: true,
        employee: updatedEmployee,
        message: "Employee updated successfully.",
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to update employee details."),
      };
    }
  };

  /* =====================================================
     CHANGE EMPLOYEE PASSWORD
  ===================================================== */

  const changePassword = async (id, newPassword) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can change passwords.",
      };
    }

    if (String(newPassword || "").length < 6) {
      return {
        success: false,
        message: "Password must contain at least 6 characters.",
      };
    }

    try {
      await api.put(`/employees/${id}`, { password: newPassword });

      log(`Password updated for ${nameOf(id)}`);

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to update password."),
      };
    }
  };

  /* =====================================================
     DELETE EMPLOYEE
  ===================================================== */

  const deleteEmployee = async (id) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can delete employees.",
      };
    }

    const employee = allEmployees.find((item) => item.id === id);

    try {
      await api.delete(`/employees/${id}`);

      setAllEmployees((previous) => previous.filter((item) => item.id !== id));

      await loadTasks();

      if (employee) {
        log(`${employee.name} was removed from the team`);
      }

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to delete employee."),
      };
    }
  };

  /* =====================================================
     PROFILE IMAGE UPLOAD
  ===================================================== */

  const uploadProfileImage = async (employeeId, file) => {
    if (!employeeId) {
      return { success: false, message: "Employee ID is missing." };
    }

    if (!file) {
      return { success: false, message: "Please select an image." };
    }

    if (!file.type.startsWith("image/")) {
      return { success: false, message: "Please select a valid image." };
    }

    if (file.size > MAX_FILE_SIZE) {
      return { success: false, message: "Image size must be less than 10 MB." };
    }

    if (
      role === "employee" &&
      String(me?.employeeId || "").toLowerCase() !==
        String(employeeId).toLowerCase()
    ) {
      return {
        success: false,
        message: "You can only change your own picture.",
      };
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await api.post(
        `/files/profile/${encodeURIComponent(employeeId)}`,
        formData
      );

      const profileImage =
        response.data.profileImage || response.data.employee?.profileImage;

      if (!profileImage?.url) {
        return {
          success: false,
          message: "Upload response did not contain the image URL.",
        };
      }

      setAllEmployees((previous) =>
        previous.map((employee) =>
          employee.employeeId === employeeId
            ? { ...employee, profileImage }
            : employee
        )
      );

      return {
        success: true,
        profileImage,
        message: "Profile picture uploaded successfully.",
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Profile image upload failed."),
      };
    }
  };

  /* =====================================================
     UPLOAD EMPLOYEE REPORT
  ===================================================== */

  const uploadEmployeeReport = async (employeeId, file) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can upload reports.",
      };
    }

    if (!file) {
      return { success: false, message: "Please select a file." };
    }

    if (file.size > MAX_FILE_SIZE) {
      return { success: false, message: "File size must be less than 10 MB." };
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await api.post(
        `/files/document/${encodeURIComponent(employeeId)}`,
        formData
      );

      const target = allEmployees.find(
        (employee) => employee.employeeId === employeeId
      );

      log(
        `Report "${file.name}" uploaded for ${target?.name ?? employeeId}`,
        target?.id ?? null
      );

      return { success: true, file: response.data.file };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Report upload failed."),
      };
    }
  };

  /* =====================================================
     GET EMPLOYEE REPORTS
  ===================================================== */

  const getEmployeeReports = async (employeeId) => {
    if (
      role !== "manager" &&
      !(
        role === "employee" &&
        String(me?.employeeId).toLowerCase() ===
          String(employeeId).toLowerCase()
      )
    ) {
      return {
        success: false,
        message: "You cannot access these reports.",
        files: [],
      };
    }

    try {
      const response = await api.get(
        `/files/employee/${encodeURIComponent(employeeId)}`
      );

      return { success: true, files: response.data.files || [] };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to load reports."),
        files: [],
      };
    }
  };

  /* =====================================================
     DELETE REPORT
  ===================================================== */

  const deleteReport = async (fileId) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can delete reports.",
      };
    }

    try {
      await api.delete(`/files/${fileId}`);
      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to delete report."),
      };
    }
  };

  /* =====================================================
     CREATE TASK
     Manager can assign to an employee or leave it open.
  ===================================================== */

  const addTask = async (data) => {
    if (role !== "manager") {
      return { success: false, message: "Only the manager can create tasks." };
    }

    const title = String(data.title || "").trim();

    if (title.length < 3) {
      return {
        success: false,
        message: "Task title must contain at least 3 characters.",
      };
    }

    const assigneeId = data.assignedTo || null;
    const assignee = assigneeId
      ? allEmployees.find((employee) => employee.id === assigneeId)
      : null;

    if (assigneeId && !assignee) {
      return { success: false, message: "Selected employee was not found." };
    }

    try {
      const response = await api.post("/tasks", {
        title,
        description: data.description || "",
        assignedTo: assignee?.id || null,
        priority: data.priority || "Medium",
        dueDate: data.dueDate || "",
        tags: data.tags || [],
        subtasks: data.subtasks || [],
      });

      const savedTask = formatTask(response.data.task || response.data);

      // socket event may already have added it; mergeTask never duplicates
      setAllTasks((previous) => mergeTask(previous, savedTask));

      log(
        assignee
          ? `New task "${title}" assigned to ${assignee.name}`
          : `New open task "${title}" created`,
        assignee?.id || null
      );

      return { success: true, task: savedTask };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to create task."),
      };
    }
  };

  /* =====================================================
     DELETE TASK
  ===================================================== */

  const deleteTask = async (taskId) => {
    if (role !== "manager") {
      return { success: false, message: "Only the manager can delete tasks." };
    }

    const task = allTasks.find((item) => item.id === taskId);

    if (!task) {
      return { success: false, message: "Task not found." };
    }

    const originalIndex = allTasks.findIndex((item) => item.id === taskId);

    setAllTasks((previous) => previous.filter((item) => item.id !== taskId));

    try {
      await api.delete(`/tasks/${taskId}`);

      log(`Task "${task.title}" was deleted`, getAssigneeId(task));

      return { success: true };
    } catch (error) {
      setAllTasks((previous) => {
        if (previous.some((item) => item.id === taskId)) {
          return previous;
        }

        const restored = [...previous];
        restored.splice(Math.min(originalIndex, restored.length), 0, task);

        return restored;
      });

      return {
        success: false,
        message: apiMessage(error, "Unable to delete task."),
      };
    }
  };

  /* =====================================================
     TASK PERMISSIONS
  ===================================================== */

  const canTouch = (task) =>
    role === "manager" ||
    (role === "employee" && getAssigneeId(task) === rawMe?.id);

  const canEdit = canTouch;

  /* =====================================================
     MOVE TASK
     Employee can only start a To-Do task.
     Manager can move between To-Do and In Progress.
  ===================================================== */

  const moveTask = async (taskId, status) => {
    if (!["todo", "inprogress"].includes(status)) {
      return {
        success: false,
        message: "Use the submission and approval workflow for completion.",
      };
    }

    const task = allTasks.find((item) => item.id === taskId);

    if (!task || !canTouch(task)) {
      return { success: false, message: "You cannot update this task." };
    }

    if (task.status === status) {
      return { success: true };
    }

    if (
      role === "employee" &&
      !(task.status === "todo" && status === "inprogress")
    ) {
      return { success: false, message: "You can only start a To-Do task." };
    }

    const previousStatus = task.status;

    setAllTasks((previous) =>
      previous.map((item) => (item.id === taskId ? { ...item, status } : item))
    );

    try {
      const response = await api.patch(`/tasks/${taskId}/status`, { status });

      const updatedTask = formatTask(response.data.task || response.data);

      setAllTasks((previous) =>
        previous.map((item) => (item.id === taskId ? updatedTask : item))
      );

      log(
        `${nameOf(getAssigneeId(task))} moved "${task.title}" to ${
          STATUS_LABEL[status] || status
        }`,
        getAssigneeId(task)
      );

      return { success: true, task: updatedTask };
    } catch (error) {
      setAllTasks((previous) =>
        previous.map((item) =>
          item.id === taskId && item.status === status
            ? { ...item, status: previousStatus }
            : item
        )
      );

      return {
        success: false,
        message: apiMessage(error, "Unable to update task status."),
      };
    }
  };

  /* =====================================================
     CLAIM OPEN TASK
  ===================================================== */

  const claimTask = async (taskId) => {
    if (role !== "employee") {
      return {
        success: false,
        message: "Only employees can claim open tasks.",
      };
    }

    const task = allTasks.find((item) => item.id === taskId);

    if (!task || task.assignedTo || task.status !== "todo") {
      return { success: false, message: "This task is no longer available." };
    }

    try {
      const response = await api.patch(`/tasks/${taskId}/claim`);

      const claimedTask = formatTask(response.data.task || response.data);

      setAllTasks((previous) =>
        previous.map((item) => (item.id === taskId ? claimedTask : item))
      );

      log(`You claimed "${task.title}"`);

      return {
        success: true,
        task: claimedTask,
        message: "Task claimed successfully.",
      };
    } catch (error) {
      await loadTasks(true);

      return {
        success: false,
        message: apiMessage(error, "Unable to claim this task."),
      };
    }
  };

  /* =====================================================
     EMPLOYEE SUBMITS WORK FOR APPROVAL
  ===================================================== */

  const submitTask = async (taskId) => {
    if (role !== "employee") {
      return {
        success: false,
        message: "Only employees can submit their work.",
      };
    }

    const task = allTasks.find((item) => item.id === taskId);

    if (!task || getAssigneeId(task) !== rawMe?.id) {
      return {
        success: false,
        message: "You can only submit your own assigned task.",
      };
    }

    if (!["inprogress", "revision_requested"].includes(task.status)) {
      return {
        success: false,
        message: "This task cannot be submitted in its current status.",
      };
    }

    try {
      const response = await api.patch(`/tasks/${taskId}/submit`);

      const updatedTask = formatTask(response.data.task || response.data);

      setAllTasks((previous) =>
        previous.map((item) => (item.id === taskId ? updatedTask : item))
      );

      log(`You submitted "${task.title}" for approval`);

      return {
        success: true,
        task: updatedTask,
        message: "Submitted for manager approval.",
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to submit task."),
      };
    }
  };

  /* =====================================================
     MANAGER APPROVES TASK
  ===================================================== */

  const approveTask = async (taskId) => {
    if (role !== "manager") {
      return { success: false, message: "Only the manager can approve tasks." };
    }

    try {
      const response = await api.patch(`/tasks/${taskId}/approve`);

      const updatedTask = formatTask(response.data.task || response.data);

      setAllTasks((previous) =>
        previous.map((item) => (item.id === taskId ? updatedTask : item))
      );

      log(`Task "${updatedTask.title}" was approved`);

      return {
        success: true,
        task: updatedTask,
        message: "Task approved successfully.",
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to approve task."),
      };
    }
  };

  /* =====================================================
     MANAGER REQUESTS CORRECTION
  ===================================================== */

  const requestCorrection = async (taskId, message) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can request corrections.",
      };
    }

    const correctionMessage = String(message || "").trim();

    if (!correctionMessage) {
      return { success: false, message: "Enter the correction instructions." };
    }

    try {
      const response = await api.patch(`/tasks/${taskId}/revision`, {
        message: correctionMessage,
      });

      const updatedTask = formatTask(response.data.task || response.data);

      setAllTasks((previous) =>
        previous.map((item) => (item.id === taskId ? updatedTask : item))
      );

      log(
        `Correction requested for "${updatedTask.title}"`,
        getAssigneeId(updatedTask)
      );

      return {
        success: true,
        task: updatedTask,
        message: "Correction request sent.",
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to request correction."),
      };
    }
  };

  /* =====================================================
     TOGGLE SUBTASK
  ===================================================== */

  const toggleSubtask = async (taskId, subId) => {
    const task = allTasks.find((item) => item.id === taskId);

    if (!task || !canTouch(task)) {
      return { success: false, message: "You cannot update this task." };
    }

    const previousSubtasks = task.subtasks || [];

    const updatedSubtasks = previousSubtasks.map((subtask) =>
      subtask.id === subId ? { ...subtask, done: !subtask.done } : subtask
    );

    setAllTasks((previous) =>
      previous.map((item) =>
        item.id === taskId ? { ...item, subtasks: updatedSubtasks } : item
      )
    );

    try {
      const response = await api.patch(`/tasks/${taskId}/subtasks/${subId}`);

      const updatedTask = formatTask(response.data.task || response.data);

      setAllTasks((previous) =>
        previous.map((item) => (item.id === taskId ? updatedTask : item))
      );

      return { success: true, task: updatedTask };
    } catch (error) {
      setAllTasks((previous) =>
        previous.map((item) =>
          item.id === taskId ? { ...item, subtasks: previousSubtasks } : item
        )
      );

      return {
        success: false,
        message: apiMessage(error, "Unable to update subtask."),
      };
    }
  };

  /* =====================================================
     PROVIDER
  ===================================================== */

  return (
    <Ctx.Provider
      value={{
        role,
        me,
        employees,
        tasks,
        visibleTasks,
        activity,
        socket,

        authLoading,
        employeesLoading,
        employeesError,
        tasksLoading,
        tasksError,

        reloadEmployees: loadEmployees,
        reloadTasks: loadTasks,

        loginManager,
        loginEmployee,
        login,
        logout,

        addEmployee,
        updateEmployee,
        changePassword,
        deleteEmployee,

        uploadProfileImage,
        uploadEmployeeReport,
        getEmployeeReports,
        deleteReport,

        addTask,
        deleteTask,
        moveTask,
        toggleSubtask,
        claimTask,
        submitTask,
        approveTask,
        requestCorrection,

        canEdit,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useApp() {
  const ctx = useContext(Ctx);

  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }

  return ctx;
}
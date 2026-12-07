
import { createContext, useContext, useEffect, useState } from "react";
import { uid, STATUS_LABEL, getAssigneeId } from "./data";
import api from "../../config/api";

const Ctx = createContext(null);

const TASK_KEY = "pulseworks_tasks_v6";
const ACT_KEY = "pulseworks_activity_v6";
const SESSION_KEY = "pulseworks_session_v6";
const TOKEN_KEY = "pulseworks_token_v6";

const MANAGER_EMPLOYEE_ID = "manager001";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/* ---------- storage helpers ---------- */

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
    /* ignore */
  }
};

/* ---------- helpers ---------- */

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

/* ---------- provider ---------- */

export function AppProvider({ children }) {
  const [allEmployees, setAllEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [employeesError, setEmployeesError] = useState("");

  const [allTasks, setAllTasks] = useState(() =>
    read(localStorage, TASK_KEY, [])
  );

  const [allActivity, setAllActivity] = useState(() =>
    read(localStorage, ACT_KEY, [])
  );

  const [session, setSession] = useState(() =>
    read(sessionStorage, SESSION_KEY, {
      role: null,
      meId: null,
    })
  );

  const [token, setToken] = useState(() =>
    localStorage.getItem(TOKEN_KEY) || ""
  );

  /* ---------- save token ---------- */

  useEffect(() => {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  }, [token]);

  /* ---------- attach JWT to API requests ---------- */

  useEffect(() => {
    const interceptorId = api.interceptors.request.use(
      (config) => {
        const currentToken = localStorage.getItem(TOKEN_KEY);

        if (currentToken) {
          config.headers = config.headers || {};
          config.headers.Authorization = `Bearer ${currentToken}`;
        }

        return config;
      },
      (error) => Promise.reject(error)
    );

    return () => {
      api.interceptors.request.eject(interceptorId);
    };
  }, []);

  /* ---------- load employees from MongoDB ---------- */

  const loadEmployees = async () => {
    try {
      const response = await api.get("/employees");
      const list = response.data.employees || response.data;

      setAllEmployees(list.map(formatEmployee));
      setEmployeesError("");
    } catch (error) {
      setEmployeesError(
        apiMessage(error, "Unable to load employees.")
      );
    } finally {
      setEmployeesLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadEmployees();
    } else {
      setAllEmployees([]);
      setEmployeesLoading(false);
    }
  }, [token]);

  useEffect(() => {
    write(localStorage, TASK_KEY, allTasks);
  }, [allTasks]);

  useEffect(() => {
    write(localStorage, ACT_KEY, allActivity);
  }, [allActivity]);

  useEffect(() => {
    write(sessionStorage, SESSION_KEY, session);
  }, [session]);

  /* ---------- who is logged in ---------- */

  const rawMe =
    allEmployees.find((e) => e.id === session.meId) || null;

  const role =
    session.role === "manager" && token
      ? "manager"
      : session.role === "employee" && rawMe && token
      ? "employee"
      : null;

  const me = rawMe;

  /* ---------- what each role can see ---------- */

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
      ? allTasks.filter((t) => getAssigneeId(t) === rawMe.id)
      : [];

  const visibleTasks = tasks;

  const activity =
    role === "manager"
      ? allActivity
      : role === "employee"
      ? allActivity.filter((a) => a.forId === rawMe.id)
      : [];

  const nameOf = (id) =>
    allEmployees.find((e) => e.id === id)?.name ?? "Unassigned";

  const log = (text, forId = null) =>
    setAllActivity((prev) =>
      [
        {
          id: uid(),
          text,
          time: new Date().toISOString(),
          forId,
        },
        ...prev,
      ].slice(0, 50)
    );

  /* ---------- authentication ---------- */

  const loginManager = async (password) => {
    const pw = String(password || "");

    if (!pw) {
      return {
        success: false,
        message: "Enter your Manager password.",
      };
    }

    try {
      const response = await api.post("/employees/login", {
        employeeId: MANAGER_EMPLOYEE_ID,
        password: pw,
      });

      const receivedToken = response.data.token;
      const employeeData = response.data.employee;

      if (!receivedToken || !employeeData) {
        return {
          success: false,
          message: "Backend did not return a valid login token.",
        };
      }

      const manager = formatEmployee(employeeData);

      if (manager.accountRole !== "manager") {
        return {
          success: false,
          message: "This account does not have Manager permission.",
        };
      }

      localStorage.setItem(TOKEN_KEY, receivedToken);
      setToken(receivedToken);

      setAllEmployees((prev) =>
        prev.some((e) => e.id === manager.id)
          ? prev.map((e) =>
              e.id === manager.id ? manager : e
            )
          : [...prev, manager]
      );

      setSession({
        role: "manager",
        meId: manager.id,
      });

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(
          error,
          "Manager login failed. Check your Employee ID and password."
        ),
      };
    }
  };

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

      const receivedToken = response.data.token;

      if (!receivedToken || !response.data.employee) {
        return {
          success: false,
          message: "Backend did not return a valid login token.",
        };
      }

      const employee = formatEmployee(response.data.employee);

      if (employee.accountRole === "manager") {
        return {
          success: false,
          message: "Please use Manager login for this account.",
        };
      }

      localStorage.setItem(TOKEN_KEY, receivedToken);
      setToken(receivedToken);

      setAllEmployees((prev) =>
        prev.some((e) => e.id === employee.id)
          ? prev.map((e) =>
              e.id === employee.id ? employee : e
            )
          : [...prev, employee]
      );

      setSession({
        role: "employee",
        meId: employee.id,
      });

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(
          error,
          "Invalid Employee ID or password."
        ),
      };
    }
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken("");

    setSession({
      role: null,
      meId: null,
    });

    setAllEmployees([]);
  };

  /* ---------- manager: add employee ---------- */

  const addEmployee = async (data) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can add employees.",
      };
    }

    const name = String(data.name || "").trim();
    const employeeId = String(data.employeeId || "").trim();
    const password = String(data.password || "");
    const designation = String(data.role || "").trim();

    if (!name || !employeeId || !designation || !password) {
      return {
        success: false,
        message: "Fill in all required fields.",
      };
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

      const saved = formatEmployee(
        response.data.employee || response.data
      );

      setAllEmployees((prev) => [...prev, saved]);

      log(`${name} joined the team as ${designation}`);

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to create employee."),
      };
    }
  };

  /* ---------- manager: update employee ---------- */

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
        (e) => e.id === id
      );

      if (!existingEmployee) {
        return {
          success: false,
          message: "Employee not found.",
        };
      }

      const updatedData = {
        name,
        employeeId,
        role: designation,
        skills: parseSkills(data.skills),
      };

      const response = await api.put(
        `/employees/${id}`,
        updatedData
      );

      const updatedEmployee = formatEmployee(
        response.data.employee || {
          ...existingEmployee,
          ...updatedData,
        }
      );

      setAllEmployees((prev) =>
        prev.map((employee) =>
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
        message: apiMessage(
          error,
          "Unable to update employee details."
        ),
      };
    }
  };

  /* ---------- manager: change password ---------- */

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
      await api.put(`/employees/${id}`, {
        password: newPassword,
      });

      log(`Password updated for ${nameOf(id)}`);

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to update password."),
      };
    }
  };

  /* ---------- manager: delete employee ---------- */

  const deleteEmployee = async (id) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can delete employees.",
      };
    }

    const employee = allEmployees.find((e) => e.id === id);

    try {
      await api.delete(`/employees/${id}`);

      setAllEmployees((prev) =>
        prev.filter((e) => e.id !== id)
      );

      setAllTasks((prev) =>
        prev.filter((t) => getAssigneeId(t) !== id)
      );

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

  /* ---------- Cloudinary: profile picture ---------- */

  const uploadProfileImage = async (employeeId, file) => {
    if (!employeeId) {
      return {
        success: false,
        message: "Employee ID is missing.",
      };
    }

    if (!file) {
      return {
        success: false,
        message: "Please select an image.",
      };
    }

    if (!file.type.startsWith("image/")) {
      return {
        success: false,
        message: "Please select a valid image.",
      };
    }

    if (file.size > MAX_FILE_SIZE) {
      return {
        success: false,
        message: "Image size must be less than 10 MB.",
      };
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
        response.data.profileImage ||
        response.data.employee?.profileImage;

      if (!profileImage?.url) {
        return {
          success: false,
          message: "Upload response did not contain the image URL.",
        };
      }

      setAllEmployees((prev) =>
        prev.map((e) =>
          e.employeeId === employeeId
            ? { ...e, profileImage }
            : e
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

  /* ---------- Cloudinary: reports ---------- */

  const uploadEmployeeReport = async (employeeId, file) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can upload reports.",
      };
    }

    if (!file) {
      return {
        success: false,
        message: "Please select a file.",
      };
    }

    if (file.size > MAX_FILE_SIZE) {
      return {
        success: false,
        message: "File size must be less than 10 MB.",
      };
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await api.post(
        `/files/document/${encodeURIComponent(employeeId)}`,
        formData
      );

      const target = allEmployees.find(
        (e) => e.employeeId === employeeId
      );

      log(
        `Report "${file.name}" uploaded for ${
          target?.name ?? employeeId
        }`,
        target?.id ?? null
      );

      return {
        success: true,
        file: response.data.file,
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Report upload failed."),
      };
    }
  };

  const getEmployeeReports = async (employeeId) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Not allowed.",
        files: [],
      };
    }

    try {
      const response = await api.get(
        `/files/employee/${encodeURIComponent(employeeId)}`
      );

      return {
        success: true,
        files: response.data.files || [],
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to load reports."),
        files: [],
      };
    }
  };

  const deleteReport = async (fileId) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Not allowed.",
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

  /* ---------- tasks (localStorage) ---------- */

  const addTask = (data) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can create tasks.",
      };
    }

    const title = String(data.title || "").trim();

    if (title.length < 3) {
      return {
        success: false,
        message: "Task title must contain at least 3 characters.",
      };
    }

    const assignee = allEmployees.find(
      (e) => e.id === data.assignedTo
    );

    if (!assignee) {
      return {
        success: false,
        message: "Select an employee to assign this task to.",
      };
    }

    const task = {
      id: uid(),
      title,
      description: data.description || "",
      assignedTo: assignee.id,
      priority: data.priority || "Medium",
      status: "todo",
      dueDate: data.dueDate || "",
      tags: data.tags || [],
      subtasks: data.subtasks || [],
      createdAt: new Date().toISOString(),
    };

    setAllTasks((prev) => [task, ...prev]);

    log(
      `New task "${title}" assigned to ${assignee.name}`,
      assignee.id
    );

    return { success: true };
  };

  const deleteTask = (taskId) => {
    if (role !== "manager") return;

    const task = allTasks.find((t) => t.id === taskId);

    setAllTasks((prev) =>
      prev.filter((t) => t.id !== taskId)
    );

    if (task) {
      log(
        `Task "${task.title}" was deleted`,
        getAssigneeId(task)
      );
    }
  };

  const canTouch = (task) =>
    role === "manager" ||
    (role === "employee" &&
      getAssigneeId(task) === rawMe?.id);

  const canEdit = canTouch;

  const moveTask = (taskId, status) => {
    if (!STATUS_LABEL[status]) return;

    const task = allTasks.find((t) => t.id === taskId);

    if (!task || task.status === status || !canTouch(task)) {
      return;
    }

    setAllTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, status } : t
      )
    );

    const who = nameOf(getAssigneeId(task));

    log(
      status === "done"
        ? `${who} completed "${task.title}"`
        : `${who} moved "${task.title}" to ${STATUS_LABEL[status]}`,
      getAssigneeId(task)
    );
  };

  const toggleSubtask = (taskId, subId) => {
    const task = allTasks.find((t) => t.id === taskId);

    if (!task || !canTouch(task)) return;

    setAllTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: (t.subtasks || []).map((s) =>
                s.id === subId
                  ? { ...s, done: !s.done }
                  : s
              ),
            }
          : t
      )
    );
  };

  /* ---------- provider ---------- */

  return (
    <Ctx.Provider
      value={{
        role,
        me,
        employees,
        tasks,
        visibleTasks,
        activity,
        employeesLoading,
        employeesError,
        reloadEmployees: loadEmployees,

        loginManager,
        loginEmployee,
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

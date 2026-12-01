import { createContext, useContext, useEffect, useState } from "react";
import { uid, STATUS_LABEL, getAssigneeId } from "./data";

const Ctx = createContext(null);

const EMP_KEY = "pulseworks_employees_v6";
const TASK_KEY = "pulseworks_tasks_v6";
const ACT_KEY = "pulseworks_activity_v6";
const SESSION_KEY = "pulseworks_session_v6";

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

const MANAGER_PASSWORD = "manager";
const stripPassword = ({ password, ...rest }) => rest;

export function AppProvider({ children }) {
  const [allEmployees, setAllEmployees] = useState(() => read(localStorage, EMP_KEY, []));
  const [allTasks, setAllTasks] = useState(() => read(localStorage, TASK_KEY, []));
  const [allActivity, setAllActivity] = useState(() => read(localStorage, ACT_KEY, []));
  const [session, setSession] = useState(() =>
    read(sessionStorage, SESSION_KEY, { role: null, meId: null })
  );

  useEffect(() => write(localStorage, EMP_KEY, allEmployees), [allEmployees]);
  useEffect(() => write(localStorage, TASK_KEY, allTasks), [allTasks]);
  useEffect(() => write(localStorage, ACT_KEY, allActivity), [allActivity]);
  useEffect(() => write(sessionStorage, SESSION_KEY, session), [session]);

  const rawMe = allEmployees.find((e) => e.id === session.meId) || null;
  const role =
    session.role === "manager" ? "manager" : session.role === "employee" && rawMe ? "employee" : null;
  const me = rawMe ? stripPassword(rawMe) : null;

  /* ---------- what each role is allowed to see ---------- */
  const employees =
    role === "manager" ? allEmployees.map(stripPassword) : role === "employee" && me ? [me] : [];
  const tasks =
    role === "manager"
      ? allTasks
      : role === "employee"
      ? allTasks.filter((t) => getAssigneeId(t) === rawMe.id)
      : [];
  const activity =
    role === "manager"
      ? allActivity
      : role === "employee"
      ? allActivity.filter((a) => a.forId === rawMe.id)
      : [];

  const nameOf = (id) => allEmployees.find((e) => e.id === id)?.name ?? "Unassigned";

  const log = (text, forId = null) =>
    setAllActivity((prev) =>
      [{ id: uid(), text, time: new Date().toISOString(), forId }, ...prev].slice(0, 50)
    );

  /* ---------- auth ---------- */
  const loginManager = (password) => {
    if (String(password) !== MANAGER_PASSWORD)
      return { success: false, message: "Incorrect manager password." };
    setSession({ role: "manager", meId: null });
    return { success: true };
  };

  const loginEmployee = (employeeId, password) => {
    const id = String(employeeId || "").trim().toLowerCase();
    const pw = String(password || "");
    if (!id || !pw)
      return { success: false, message: "Enter your Employee ID and password." };

    // read the latest saved list (manager may have created the account in another tab)
    const saved = read(localStorage, EMP_KEY, []);
    const found = saved.find(
      (e) => String(e.employeeId).trim().toLowerCase() === id && String(e.password) === pw
    );
    if (!found)
      return { success: false, message: "Invalid Employee ID or password." };

    setAllEmployees(saved);
    setSession({ role: "employee", meId: found.id });
    return { success: true };
  };

  const logout = () => setSession({ role: null, meId: null });

  /* ---------- manager only ---------- */
  const addEmployee = (data) => {
    if (role !== "manager")
      return { success: false, message: "Only the manager can add employees." };

    const name = String(data.name || "").trim();
    const employeeId = String(data.employeeId || "").trim();
    const password = String(data.password || "");
    const designation = String(data.role || "").trim();
    const skills = String(data.skills || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (!name || !employeeId || !designation || !password)
      return { success: false, message: "Fill in all required fields." };
    if (password.length < 6)
      return { success: false, message: "Password must contain at least 6 characters." };

    const saved = read(localStorage, EMP_KEY, []);
    if (saved.some((e) => String(e.employeeId).trim().toLowerCase() === employeeId.toLowerCase()))
      return { success: false, message: "This Employee ID already exists." };

    const employee = {
      id: uid(),
      name,
      employeeId,
      password,
      role: designation,
      skills,
      createdAt: new Date().toISOString(),
    };
    setAllEmployees([...saved, employee]);
    log(`${name} joined the team as ${designation}`);
    return { success: true };
  };

  const changePassword = (id, newPassword) => {
    if (role !== "manager")
      return { success: false, message: "Only the manager can change passwords." };
    if (String(newPassword || "").length < 6)
      return { success: false, message: "Password must contain at least 6 characters." };
    setAllEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, password: newPassword } : e)));
    log(`Password updated for ${nameOf(id)}`);
    return { success: true };
  };

  const addTask = (data) => {
    if (role !== "manager")
      return { success: false, message: "Only the manager can create tasks." };

    const title = String(data.title || "").trim();
    if (title.length < 3)
      return { success: false, message: "Task title must contain at least 3 characters." };

    const assignee = allEmployees.find((e) => e.id === data.assignedTo);
    if (!assignee)
      return { success: false, message: "Select an employee to assign this task to." };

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
    log(`New task "${title}" assigned to ${assignee.name}`, assignee.id);
    return { success: true };
  };

  const deleteTask = (taskId) => {
    if (role !== "manager") return;
    const t = allTasks.find((x) => x.id === taskId);
    setAllTasks((prev) => prev.filter((x) => x.id !== taskId));
    if (t) log(`Task "${t.title}" was deleted`, getAssigneeId(t));
  };

  /* ---------- manager (any task) / employee (own tasks only) ---------- */
  const canTouch = (task) =>
    role === "manager" || (role === "employee" && getAssigneeId(task) === rawMe?.id);

  const moveTask = (taskId, status) => {
    if (!STATUS_LABEL[status]) return;
    const t = allTasks.find((x) => x.id === taskId);
    if (!t || t.status === status || !canTouch(t)) return;
    setAllTasks((prev) => prev.map((x) => (x.id === taskId ? { ...x, status } : x)));
    const who = nameOf(getAssigneeId(t));
    log(
      status === "done"
        ? `${who} completed "${t.title}"`
        : `${who} moved "${t.title}" to ${STATUS_LABEL[status]}`,
      getAssigneeId(t)
    );
  };

  const toggleSubtask = (taskId, subId) => {
    const t = allTasks.find((x) => x.id === taskId);
    if (!t || !canTouch(t)) return;
    setAllTasks((prev) =>
      prev.map((x) =>
        x.id === taskId
          ? { ...x, subtasks: (x.subtasks || []).map((s) => (s.id === subId ? { ...s, done: !s.done } : s)) }
          : x
      )
    );
  };

  return (
    <Ctx.Provider
      value={{
        role, me, employees, tasks, activity,
        loginManager, loginEmployee, logout,
        addEmployee, changePassword,
        addTask, deleteTask, moveTask, toggleSubtask,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
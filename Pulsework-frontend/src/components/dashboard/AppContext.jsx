
/* eslint-disable react-refresh/only-export-components */

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";

import { uid, STATUS_LABEL, getAssigneeId } from "./data";
import { io } from "socket.io-client";
import api, { SOCKET_BASE_URL } from "../../config/api";

const Ctx = createContext(null);

const ACT_KEY = "pulseworks_activity_v6";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MANAGER_EMPLOYEE_ID = "manager001";
const TOKEN_KEY = "pulseworks_auth_token";
const SESSION_KEY = "pulseworks_session_v6";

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
    // Ignore storage errors.
  }
};

/* ---------- employee helper ---------- */

const formatEmployee = (employee) => ({
  id: employee._id || employee.id,
  name: employee.name,
  employeeId: employee.employeeId,
  role: employee.role,
  accountRole: employee.accountRole || "employee",
  skills: Array.isArray(employee.skills) ? employee.skills : [],
  profileImage: {
    url: employee.profileImage?.url || "",
    publicId: employee.profileImage?.publicId || "",
  },
  createdAt: employee.createdAt,
});

/* ---------- ID helper ---------- */

const getId = (value) => {
  if (!value) return null;

  if (typeof value === "object") {
    return value._id || value.id || null;
  }

  return value;
};

/* ---------- group helper ---------- */

const formatGroup = (group) => ({
  ...group,
  id: group._id || group.id,
  members: (group.members || []).map((member) => {
    if (typeof member === "object" && member !== null) {
      return formatEmployee(member);
    }

    return member;
  }),
  createdBy: getId(group.createdBy),
});

const groupHasEmployee = (group, employeeId) =>
  (group?.members || []).some(
    (member) => String(getId(member)) === String(employeeId)
  );

/* ---------- project helper ---------- */

const formatProject = (project) => ({
  ...project,
  id: String(project._id || project.id || ""),
  taskGroupId: getId(project.taskGroupId) || null,
  members: (project.members || []).map((member) => {
    if (typeof member === "object" && member !== null) {
      return formatEmployee(member);
    }

    return member;
  }),
  createdBy: getId(project.createdBy),
  milestones: (project.milestones || []).map((milestone) => ({
    ...milestone,
    id: milestone._id || milestone.id,
  })),
  teamTasks: (project.teamTasks || []).map((task) => ({
    ...task,
    id: task._id || task.id,
    assignedTo: Array.isArray(task.assignedTo)
      ? task.assignedTo
      : task.assignedTo
        ? [task.assignedTo]
        : [],
  })),
});

/* ---------- task helper ---------- */

const formatTask = (task) => {
  const assignedEmployee =
    task.assignedTo && typeof task.assignedTo === "object"
      ? task.assignedTo
      : null;

  const assignedGroup =
    task.assignedGroup && typeof task.assignedGroup === "object"
      ? task.assignedGroup
      : null;

  return {
    ...task,
    id: task._id || task.id,

    assignedTo: assignedEmployee
      ? assignedEmployee._id || assignedEmployee.id
      : task.assignedTo || null,

    assignedToName: assignedEmployee?.name || "",
    assignedToEmployeeId: assignedEmployee?.employeeId || "",

    assignedGroup: assignedGroup
      ? {
          ...assignedGroup,
          id: assignedGroup._id || assignedGroup.id,
          members: assignedGroup.members || [],
        }
      : task.assignedGroup || null,

    assignedGroupId: getId(task.assignedGroup),

    subtasks: (task.subtasks || []).map((subtask) => ({
      ...subtask,
      id: subtask.id || subtask._id || uid(),
    })),
  };
};

/* ---------- error helper ---------- */

const apiMessage = (error, fallback) =>
  error.response?.data?.message ||
  (error.request
    ? "Cannot reach the server. Check that the backend is running."
    : error.message || fallback);

/* ---------- skills helper ---------- */

const parseSkills = (skills) =>
  Array.isArray(skills)
    ? skills
    : String(skills || "")
        .split(",")
        .map((skill) => skill.trim())
        .filter(Boolean);

/* ---------- provider ---------- */

export function AppProvider({ children }) {
  const [allEmployees, setAllEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [employeesError, setEmployeesError] = useState("");

  const [allTasks, setAllTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState("");

  const [taskGroups, setTaskGroups] = useState([]);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [groupsError, setGroupsError] = useState("");

  const [groupProjects, setGroupProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState("");

  const [projectEmployees, setProjectEmployees] = useState([]);

  const [allActivity, setAllActivity] = useState(() =>
    read(localStorage, ACT_KEY, [])
  );

  /* ---------- restore tab session ---------- */

  const [session, setSession] = useState(() => {
    const savedToken = sessionStorage.getItem(TOKEN_KEY);
    const savedSession = read(sessionStorage, SESSION_KEY, null);

    if (
      savedToken &&
      savedSession?.role &&
      savedSession?.meId
    ) {
      return {
        role: savedSession.role,
        meId: savedSession.meId,
      };
    }

    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(SESSION_KEY);

    return {
      role: null,
      meId: null,
    };
  });

  const [authLoading] = useState(false);
  const [socket, setSocket] = useState(null);

  /* ---------- current logged-in user ---------- */

  const rawMe =
    allEmployees.find(
      (employee) => String(employee.id) === String(session.meId)
    ) || null;

  const role =
    session.role === "manager"
      ? "manager"
      : session.role === "employee" && rawMe
        ? "employee"
        : null;

  const me = rawMe;

  /* ---------- live socket connection ---------- */

  useEffect(() => {
    const token = sessionStorage.getItem(TOKEN_KEY);

    if (!session.meId || !session.role || !token) {
      return undefined;
    }

    const client = io(SOCKET_BASE_URL, {
      withCredentials: true,
      auth: { token },
      transports: ["websocket", "polling"],
    });

    const connectTimer = setTimeout(() => {
      setSocket(client);
    }, 0);

    return () => {
      clearTimeout(connectTimer);
      client.disconnect();
      setSocket(null);
    };
  }, [session.meId, session.role]);

  /* ---------- clear invalid session ---------- */

  const clearSession = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(SESSION_KEY);

    setSession({
      role: null,
      meId: null,
    });

    setAllEmployees([]);
    setAllTasks([]);
    setTaskGroups([]);
    setGroupProjects([]);
    setProjectEmployees([]);

    setEmployeesLoading(false);
    setTasksLoading(false);
    setGroupsLoading(false);
    setProjectsLoading(false);
  }, []);

  /* ---------- load employees ---------- */

  const loadEmployees = useCallback(async () => {
    if (!session.meId || !session.role) return [];

    setEmployeesLoading(true);

    try {
      let response;

      if (session.role === "manager") {
        response = await api.get("/employees");

        const list =
          response.data.employees || response.data;

        const formatted = (
          Array.isArray(list) ? list : []
        ).map(formatEmployee);

        setAllEmployees(formatted);
        setProjectEmployees(formatted);
        setEmployeesError("");

        return formatted;
      }

      response = await api.get(
        `/employees/${encodeURIComponent(session.meId)}`
      );

      const employeeData =
        response.data.employee || response.data;

      const formatted = employeeData
        ? [formatEmployee(employeeData)]
        : [];

      setAllEmployees(formatted);
      setEmployeesError("");

      return formatted;
    } catch (error) {
      setEmployeesError(
        apiMessage(error, "Unable to load employees.")
      );

      if (error.response?.status === 401) {
        clearSession();
      }

      return [];
    } finally {
      setEmployeesLoading(false);
    }
  }, [session.meId, session.role, clearSession]);

  /* ---------- load tasks ---------- */

  const loadTasks = useCallback(async () => {
    if (!session.meId || !session.role) return [];

    setTasksLoading(true);

    try {
      const response = await api.get("/tasks");

      const list =
        response.data.tasks || response.data;

      const formatted = (
        Array.isArray(list) ? list : []
      ).map(formatTask);

      setAllTasks(formatted);
      setTasksError("");

      return formatted;
    } catch (error) {
      setTasksError(
        apiMessage(error, "Unable to load tasks.")
      );

      if (error.response?.status === 401) {
        clearSession();
      }

      return [];
    } finally {
      setTasksLoading(false);
    }
  }, [session.meId, session.role, clearSession]);

  /* ---------- load task groups ---------- */

  const loadTaskGroups = useCallback(async () => {
    if (!session.meId || !session.role) return [];

    setGroupsLoading(true);

    try {
      const response = await api.get("/task-groups");

      const list =
        response.data.groups ||
        response.data.taskGroups ||
        response.data;

      const formatted = (
        Array.isArray(list) ? list : []
      ).map(formatGroup);

      setTaskGroups(formatted);
      setGroupsError("");

      return formatted;
    } catch (error) {
      setGroupsError(
        apiMessage(error, "Unable to load task groups.")
      );

      if (error.response?.status === 401) {
        clearSession();
      }

      return [];
    } finally {
      setGroupsLoading(false);
    }
  }, [session.meId, session.role, clearSession]);

  /* ---------- create task group: manager only ---------- */

  const createTaskGroup = async (data) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can create task groups.",
      };
    }

    const name = String(data?.name || "").trim();

    const memberIds = [
      ...new Set(
        (Array.isArray(data?.memberIds) ? data.memberIds : [])
          .map(getId)
          .filter(Boolean)
          .map(String)
      ),
    ];

    if (!name) {
      return {
        success: false,
        message: "Enter a task group name.",
      };
    }

    if (memberIds.length < 2) {
      return {
        success: false,
        message: "Select at least two employees.",
      };
    }

    try {
      const response = await api.post("/task-groups", {
        name,
        memberIds,
      });

      const groupData =
        response.data.group ||
        response.data.taskGroup ||
        response.data;

      const savedGroup = formatGroup(groupData);

      setTaskGroups((previous) => [
        savedGroup,
        ...previous.filter(
          (group) => String(group.id) !== String(savedGroup.id)
        ),
      ]);

      setGroupsError("");

      return {
        success: true,
        group: savedGroup,
        message: "Task group created successfully.",
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to create task group."
        ),
      };
    }
  };

  /* ---------- activity storage ---------- */

  useEffect(() => {
    write(localStorage, ACT_KEY, allActivity);
  }, [allActivity]);

  /* ---------- load group projects ---------- */

  const loadGroupProjects = useCallback(async () => {
    if (!session.meId || !session.role) return [];

    setProjectsLoading(true);

    try {
      const response = await api.get("/projects");

      const projects =
        response.data.projects ||
        (Array.isArray(response.data) ? response.data : []);

      const formattedProjects = projects
        .filter((project) => project.type === "group")
        .map(formatProject);

      setGroupProjects(formattedProjects);
      setProjectsError("");

      return formattedProjects;
    } catch (error) {
      setProjectsError(
        apiMessage(error, "Unable to load group projects.")
      );

      if (error.response?.status === 401) {
        clearSession();
      }

      return [];
    } finally {
      setProjectsLoading(false);
    }
  }, [session.role, session.meId, clearSession]);

  /* ---------- get one group project directly by ID ---------- */

  const getGroupProjectById = useCallback(
    async (projectId) => {
      if (!session.meId || !session.role || !projectId) {
        return {
          success: false,
          message: "Invalid project request.",
        };
      }

      try {
        const response = await api.get(
          `/projects/${encodeURIComponent(projectId)}`
        );

        const projectData =
          response.data.project || response.data;

        if (
          !projectData ||
          !(projectData._id || projectData.id)
        ) {
          return {
            success: false,
            message: "The server did not return project details.",
          };
        }

        const project = formatProject(projectData);

        if (project.type !== "group") {
          return {
            success: false,
            message: "This is not a group project.",
          };
        }

        setGroupProjects((previous) => [
          project,
          ...previous.filter(
            (item) => String(item.id) !== String(project.id)
          ),
        ]);

        setProjectsError("");

        return {
          success: true,
          project,
        };
      } catch (error) {
        return {
          success: false,
          message: apiMessage(
            error,
            "Unable to load this group project."
          ),
        };
      }
    },
    [session.meId, session.role]
  );

  /* ---------- load employees for project member selection ---------- */

  const loadProjectEmployees = useCallback(async () => {
    if (!session.meId || !session.role) return;

    try {
      if (session.role === "manager") {
        const response = await api.get("/employees");

        const list =
          response.data.employees || response.data;

        setProjectEmployees(
          (Array.isArray(list) ? list : []).map(formatEmployee)
        );
      } else {
        const response = await api.get("/projects/employees");

        const list =
          response.data.employees || response.data;

        setProjectEmployees(
          (Array.isArray(list) ? list : []).map(formatEmployee)
        );
      }
    } catch (error) {
      console.error(
        "Unable to load project employees:",
        error.response?.data?.message || error.message
      );

      if (error.response?.status === 401) {
        clearSession();
      }
    }
  }, [session.role, session.meId, clearSession]);

  /* ---------- create group project: manager only ---------- */

  const createGroupProject = async (data) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can create group projects.",
      };
    }

    const name = String(data?.name || "").trim();
    const description = String(data?.description || "").trim();
    const taskGroupId = String(data?.taskGroupId || "").trim();

    if (!name) {
      return {
        success: false,
        message: "Enter a project name.",
      };
    }

    if (!taskGroupId) {
      return {
        success: false,
        message: "Select an existing task group.",
      };
    }

    const selectedGroup = taskGroups.find(
      (group) => String(group._id || group.id) === taskGroupId
    );

    if (!selectedGroup) {
      return {
        success: false,
        message: "The selected task group was not found.",
      };
    }

    const memberIds = [
      ...new Set(
        (Array.isArray(data.memberIds) ? data.memberIds : [])
          .map(getId)
          .filter(Boolean)
          .map(String)
      ),
    ];

    if (memberIds.length < 2) {
      return {
        success: false,
        message:
          "The selected task group must contain at least two employees.",
      };
    }

    try {
      const response = await api.post("/projects", {
        name,
        description,
        type: "group",
        taskGroupId,
        memberIds,
        dueDate: data.dueDate || "",
      });

      const projectData =
        response.data.project || response.data;

      if (!(projectData?._id || projectData?.id)) {
        return {
          success: false,
          message: "The server did not return the created project ID.",
        };
      }

      const savedProject = formatProject(projectData);

      if (!savedProject.taskGroupId) {
        return {
          success: false,
          message: "The server did not return the linked TaskGroup ID.",
        };
      }

      setGroupProjects((previous) => [
        savedProject,
        ...previous.filter(
          (project) => String(project.id) !== String(savedProject.id)
        ),
      ]);

      setProjectsError("");

      return {
        success: true,
        project: savedProject,
        message: "Group project created successfully.",
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to create group project."
        ),
      };
    }
  };

  /* ---------- link existing group project to a task group: manager only ---------- */

  const linkGroupProject = async (projectId, taskGroupId) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can link group projects.",
      };
    }

    const cleanProjectId = String(projectId || "").trim();
    const cleanGroupId = String(taskGroupId || "").trim();

    if (!cleanProjectId || !cleanGroupId) {
      return {
        success: false,
        message: "Project ID and Task Group ID are required.",
      };
    }

    try {
      const response = await api.put(
        `/projects/${encodeURIComponent(cleanProjectId)}`,
        { taskGroupId: cleanGroupId }
      );

      const projectData = response.data?.project || response.data;
      const savedProject = projectData?._id || projectData?.id
        ? formatProject(projectData)
        : null;

      if (savedProject) {
        setGroupProjects((previous) => [
          savedProject,
          ...previous.filter(
            (project) => String(project.id) !== String(savedProject.id)
          ),
        ]);
      } else {
        await loadGroupProjects();
      }

      setProjectsError("");

      return {
        success: true,
        project: savedProject,
        message: "Group project linked to task group successfully.",
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to link group project."
        ),
      };
    }
  };

  /* ---------- load data once after authentication ---------- */

  useEffect(() => {
    if (authLoading || !session.meId || !session.role) {
      return;
    }

    let cancelled = false;

    const loadInitialData = async () => {
      const requests = [
        loadEmployees(),
        loadTasks(),
        loadTaskGroups(),
        loadGroupProjects(),
      ];

      // Managers already receive all employees from loadEmployees().
      if (session.role !== "manager") {
        requests.push(loadProjectEmployees());
      }

      await Promise.all(requests);
    };

    if (!cancelled) {
      loadInitialData();
    }

    return () => {
      cancelled = true;
    };
  }, [
    authLoading,
    session.role,
    session.meId,
    loadEmployees,
    loadTasks,
    loadTaskGroups,
    loadGroupProjects,
    loadProjectEmployees,
  ]);

  /* ---------- role-based employee visibility ---------- */

  const employees =
    role === "manager"
      ? allEmployees.filter(
          (employee) => employee.accountRole !== "manager"
        )
      : role === "employee" && me
        ? [me]
        : [];

  /* ---------- role-based task visibility ---------- */

  const tasks =
    role === "manager"
      ? allTasks
      : role === "employee"
        ? allTasks.filter((task) => {
            const individuallyAssigned =
              String(getAssigneeId(task)) === String(rawMe?.id);

            const group = task.assignedGroup;

            const assignedGroupId =
              task.assignedGroupId || getId(group);

            const matchingGroup = taskGroups.find(
              (item) =>
                String(item.id) === String(assignedGroupId)
            );

            const groupAssigned =
              groupHasEmployee(group, rawMe?.id) ||
              groupHasEmployee(matchingGroup, rawMe?.id);

            return individuallyAssigned || groupAssigned;
          })
        : [];

  const visibleTasks = tasks;

  /* ---------- role-based project visibility ---------- */

  const visibleGroupProjects =
    role === "manager"
      ? groupProjects
      : role === "employee"
        ? groupProjects.filter((project) =>
            (project.members || []).some(
              (member) =>
                String(getId(member)) === String(rawMe?.id)
            )
          )
        : [];

  /* ---------- role-based activity visibility ---------- */

  const activity =
    role === "manager"
      ? allActivity
      : role === "employee"
        ? allActivity.filter(
            (item) => String(item.forId) === String(rawMe?.id)
          )
        : [];

  /* ---------- employee name ---------- */

  const nameOf = (id) =>
    allEmployees.find(
      (employee) => String(employee.id) === String(id)
    )?.name ?? "Unassigned";

  /* ---------- activity log ---------- */

  const log = (message, forId = null) => {
    setAllActivity((previous) =>
      [
        {
          id: uid(),
          text: message,
          time: new Date().toISOString(),
          forId,
        },
        ...previous,
      ].slice(0, 50)
    );
  };

  /* ---------- manager login ---------- */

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

      const employeeData = response.data.employee;
      const token = response.data.token;

      if (!employeeData || !token) {
        return {
          success: false,
          message: "Backend did not return valid login details.",
        };
      }

      const manager = formatEmployee(employeeData);

      if (manager.accountRole !== "manager") {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(SESSION_KEY);

        return {
          success: false,
          message: "This account does not have Manager permission.",
        };
      }

      sessionStorage.setItem(TOKEN_KEY, token);

      const newSession = {
        role: "manager",
        meId: manager.id,
      };

      write(sessionStorage, SESSION_KEY, newSession);

      setAllEmployees((previous) =>
        previous.some(
          (employee) => String(employee.id) === String(manager.id)
        )
          ? previous.map((employee) =>
              String(employee.id) === String(manager.id)
                ? manager
                : employee
            )
          : [...previous, manager]
      );

      setSession(newSession);

      return {
        success: true,
      };
    } catch (error) {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(SESSION_KEY);

      setSession({
        role: null,
        meId: null,
      });

      setAllEmployees([]);
      setAllTasks([]);
      setTaskGroups([]);
      setGroupProjects([]);

      return {
        success: false,
        message: apiMessage(
          error,
          "Manager login failed. Check your password."
        ),
      };
    }
  };

  /* ---------- employee login ---------- */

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
      const token = response.data.token;

      if (!employeeData || !token) {
        return {
          success: false,
          message: "Backend did not return valid login details.",
        };
      }

      const employee = formatEmployee(employeeData);

      if (employee.accountRole === "manager") {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(SESSION_KEY);

        return {
          success: false,
          message: "Please use Manager login for this account.",
        };
      }

      sessionStorage.setItem(TOKEN_KEY, token);

      const newSession = {
        role: "employee",
        meId: employee.id,
      };

      write(sessionStorage, SESSION_KEY, newSession);

      setAllEmployees((previous) =>
        previous.some(
          (item) => String(item.id) === String(employee.id)
        )
          ? previous.map((item) =>
              String(item.id) === String(employee.id)
                ? employee
                : item
            )
          : [...previous, employee]
      );

      setSession(newSession);

      return {
        success: true,
      };
    } catch (error) {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(SESSION_KEY);

      setSession({
        role: null,
        meId: null,
      });

      setAllEmployees([]);
      setAllTasks([]);
      setTaskGroups([]);
      setGroupProjects([]);

      return {
        success: false,
        message: apiMessage(
          error,
          "Invalid Employee ID or password."
        ),
      };
    }
  };

  /* ---------- logout ---------- */

  const logout = async () => {
    try {
      await api.post("/employees/logout");
    } catch (error) {
      console.error("Logout request failed:", error);
    } finally {
      clearSession();

      setAllActivity([]);

      setEmployeesError("");
      setTasksError("");
      setGroupsError("");
      setProjectsError("");
    }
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

      setAllEmployees((previous) => [
        ...previous,
        saved,
      ]);

      setProjectEmployees((previous) => [
        ...previous,
        saved,
      ]);

      log(`${name} joined the team as ${designation}`);

      return {
        success: true,
      };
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
        (employee) => String(employee.id) === String(id)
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

      setAllEmployees((previous) =>
        previous.map((employee) =>
          String(employee.id) === String(id)
            ? updatedEmployee
            : employee
        )
      );

      setProjectEmployees((previous) =>
        previous.map((employee) =>
          String(employee.id) === String(id)
            ? updatedEmployee
            : employee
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

      return {
        success: true,
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to update password."
        ),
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

    const employee = allEmployees.find(
      (item) => String(item.id) === String(id)
    );

    try {
      await api.delete(`/employees/${id}`);

      setAllEmployees((previous) =>
        previous.filter((item) => String(item.id) !== String(id))
      );

      setProjectEmployees((previous) =>
        previous.filter((item) => String(item.id) !== String(id))
      );

      await loadTasks();
      await loadTaskGroups();
      await loadGroupProjects();

      if (employee) {
        log(`${employee.name} was removed from the team`);
      }

      return {
        success: true,
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to delete employee."
        ),
      };
    }
  };

  /* ---------- profile picture upload ---------- */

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
        message: apiMessage(
          error,
          "Profile image upload failed."
        ),
      };
    }
  };

  /* ---------- manager: upload employee report ---------- */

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
        (employee) => employee.employeeId === employeeId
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
        message: apiMessage(
          error,
          "Report upload failed."
        ),
      };
    }
  };

  /* ---------- get employee reports ---------- */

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

      return {
        success: true,
        files: response.data.files || [],
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to load reports."
        ),
        files: [],
      };
    }
  };

  /* ---------- manager: delete report ---------- */

  const deleteReport = async (fileId) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can delete reports.",
      };
    }

    try {
      await api.delete(`/files/${fileId}`);

      return {
        success: true,
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to delete report."
        ),
      };
    }
  };

  /* ---------- manager: create task ---------- */

  const addTask = async (data) => {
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

    const assignedGroupId = data.assignedGroup || null;

    const selectedGroup = assignedGroupId
      ? taskGroups.find(
          (group) => String(group.id) === String(assignedGroupId)
        )
      : null;

    const assignee = data.assignedTo
      ? allEmployees.find(
          (employee) => String(employee.id) === String(data.assignedTo)
        )
      : null;

    if (assignedGroupId && !selectedGroup) {
      return {
        success: false,
        message: "Select a valid task group.",
      };
    }

    if (!assignedGroupId && !assignee) {
      return {
        success: false,
        message: "Select an employee or task group.",
      };
    }

    const temporaryId = `temp-${uid()}`;

    const optimisticTask = {
      id: temporaryId,
      title,
      description: data.description || "",
      assignedTo: assignee?.id || null,
      assignedToName: assignee?.name || "",
      assignedToEmployeeId: assignee?.employeeId || "",
      assignedGroup: selectedGroup || null,
      assignedGroupId: selectedGroup?.id || null,
      priority: data.priority || "Medium",
      status: "todo",
      dueDate: data.dueDate || "",
      tags: data.tags || [],
      subtasks: (data.subtasks || []).map((subtask) => ({
        ...subtask,
        id: subtask.id || uid(),
      })),
      createdAt: new Date().toISOString(),
      _optimistic: true,
    };

    setAllTasks((previous) => [
      optimisticTask,
      ...previous,
    ]);

    try {
      const payload = {
        title,
        description: data.description || "",
        priority: data.priority || "Medium",
        status: "todo",
        dueDate: data.dueDate || "",
        tags: data.tags || [],
        subtasks: data.subtasks || [],
      };

      if (assignedGroupId) {
        payload.assignedGroup = assignedGroupId;
      } else {
        payload.assignedTo = assignee.id;
      }

      const response = await api.post("/tasks", payload);

      const savedTask = formatTask(
        response.data.task || response.data
      );

      setAllTasks((previous) =>
        previous.map((task) =>
          task.id === temporaryId ? savedTask : task
        )
      );

      if (selectedGroup) {
        selectedGroup.members.forEach((member) => {
          const memberId = getId(member);

          log(
            `New group task "${title}" assigned to ${selectedGroup.name}`,
            memberId
          );
        });
      } else {
        log(
          `New task "${title}" assigned to ${assignee.name}`,
          assignee.id
        );
      }

      return {
        success: true,
        task: savedTask,
      };
    } catch (error) {
      setAllTasks((previous) =>
        previous.filter((task) => task.id !== temporaryId)
      );

      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to create task."
        ),
      };
    }
  };

  /* ---------- manager: delete task ---------- */

  const deleteTask = async (taskId) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can delete tasks.",
      };
    }

    const task = allTasks.find(
      (item) => String(item.id) === String(taskId)
    );

    if (!task) {
      return {
        success: false,
        message: "Task not found.",
      };
    }

    const originalIndex = allTasks.findIndex(
      (item) => String(item.id) === String(taskId)
    );

    setAllTasks((previous) =>
      previous.filter((item) => String(item.id) !== String(taskId))
    );

    try {
      await api.delete(`/tasks/${taskId}`);

      log(
        `Task "${task.title}" was deleted`,
        getAssigneeId(task)
      );

      return {
        success: true,
      };
    } catch (error) {
      setAllTasks((previous) => {
        if (previous.some((item) => String(item.id) === String(taskId))) {
          return previous;
        }

        const restored = [...previous];

        restored.splice(
          Math.min(originalIndex, restored.length),
          0,
          task
        );

        return restored;
      });

      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to delete task."
        ),
      };
    }
  };

  /* ---------- task permissions ---------- */

  const canTouch = (task) => {
    if (role === "manager") return true;

    if (role !== "employee" || !rawMe) return false;

    const individuallyAssigned =
      String(getAssigneeId(task)) === String(rawMe.id);

    const assignedGroupId =
      task.assignedGroupId || getId(task.assignedGroup);

    const matchingGroup = taskGroups.find(
      (group) =>
        String(group.id) === String(assignedGroupId)
    );

    const groupAssigned =
      groupHasEmployee(task.assignedGroup, rawMe.id) ||
      groupHasEmployee(matchingGroup, rawMe.id);

    return individuallyAssigned || groupAssigned;
  };

  const canEdit = canTouch;

  /* ---------- update task status ---------- */

  const moveTask = async (taskId, status) => {
    const task = allTasks.find(
      (item) => String(item.id) === String(taskId)
    );

    if (!task) {
      return {
        success: false,
        message: "Task not found.",
      };
    }

    if (!canTouch(task)) {
      return {
        success: false,
        message: "You cannot update this task.",
      };
    }

    if (!STATUS_LABEL[status]) {
      return {
        success: false,
        message: "Invalid task status.",
      };
    }

    if (task.status === status) {
      return { success: true };
    }

    const previousStatus = task.status;

    if (role === "employee" && status === "done") {
      if (
        !["inprogress", "revision_requested"].includes(task.status)
      ) {
        return {
          success: false,
          message: "Start the task before submitting it.",
        };
      }

      try {
        const response = await api.post(
          `/tasks/${taskId}/submit`
        );

        const updatedTask = formatTask(
          response.data.task || response.data
        );

        setAllTasks((previous) =>
          previous.map((item) =>
            String(item.id) === String(taskId)
              ? updatedTask
              : item
          )
        );

        log(
          `Submitted "${task.title}" for manager approval`,
          rawMe?.id
        );

        return {
          success: true,
          message: "Task submitted for manager approval.",
          task: updatedTask,
        };
      } catch (error) {
        return {
          success: false,
          message: apiMessage(
            error,
            "Unable to submit task for approval."
          ),
        };
      }
    }

    if (
      role === "employee" &&
      status !== "inprogress"
    ) {
      return {
        success: false,
        message:
          "Employees can submit completed work for manager approval.",
      };
    }

    if (
      role === "employee" &&
      task.status !== "todo"
    ) {
      return {
        success: false,
        message: "Only To-Do tasks can be started.",
      };
    }

    setAllTasks((previous) =>
      previous.map((item) =>
        String(item.id) === String(taskId)
          ? { ...item, status }
          : item
      )
    );

    try {
      const response =
        role === "employee"
          ? await api.patch(
              `/tasks/${taskId}/status`,
              { status }
            )
          : await api.put(
              `/tasks/${taskId}`,
              { status }
            );

      const updatedTask = formatTask(
        response.data.task || response.data
      );

      setAllTasks((previous) =>
        previous.map((item) =>
          String(item.id) === String(taskId)
            ? updatedTask
            : item
        )
      );

      const who =
        task.assignedGroup?.name ||
        nameOf(getAssigneeId(task));

      log(
        `${who} moved "${task.title}" to ${STATUS_LABEL[status]}`,
        rawMe?.id || getAssigneeId(task)
      );

      return {
        success: true,
        task: updatedTask,
      };
    } catch (error) {
      setAllTasks((previous) =>
        previous.map((item) =>
          String(item.id) === String(taskId)
            ? { ...item, status: previousStatus }
            : item
        )
      );

      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to update task status."
        ),
      };
    }
  };

  /* ---------- manager: update task ---------- */

  const updateTask = async (taskId, updates) => {
    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can update task details.",
      };
    }

    try {
      const response = await api.put(`/tasks/${taskId}`, updates);
      const updatedTask = formatTask(
        response.data.task || response.data
      );

      setAllTasks((previous) =>
        previous.map((item) =>
          String(item.id) === String(taskId) ? updatedTask : item
        )
      );

      return {
        success: true,
        task: updatedTask,
        message: response.data.message || "Task updated successfully.",
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to update task."),
      };
    }
  };

  /* ---------- update group project team task status ---------- */

  const updateTeamTaskStatus = async (projectId, taskId, status) => {
    try {
      const response = await api.patch(
        `/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/status`,
        { status }
      );

      const projectData = response.data?.project;
      if (projectData) {
        const formatted = formatProject(projectData);
        setGroupProjects((previous) =>
          previous.map((p) =>
            String(p.id) === String(formatted.id) ? formatted : p
          )
        );
      } else {
        await loadGroupProjects();
      }

      return {
        success: true,
        message: response.data?.message || "Team task status updated.",
      };
    } catch (error) {
      return {
        success: false,
        message: apiMessage(error, "Unable to update team task status."),
      };
    }
  };

  /* ---------- toggle subtask ---------- */

  const toggleSubtask = async (taskId, subId) => {
    const task = allTasks.find(
      (item) => String(item.id) === String(taskId)
    );

    if (!task || !canTouch(task)) {
      return {
        success: false,
        message: "You cannot update this task.",
      };
    }

    if (role !== "manager") {
      return {
        success: false,
        message: "Only the manager can update subtasks.",
      };
    }

    const previousSubtasks = task.subtasks || [];

    const updatedSubtasks = previousSubtasks.map((subtask) =>
      String(subtask.id) === String(subId)
        ? { ...subtask, done: !subtask.done }
        : subtask
    );

    setAllTasks((previous) =>
      previous.map((item) =>
        String(item.id) === String(taskId)
          ? { ...item, subtasks: updatedSubtasks }
          : item
      )
    );

    try {
      const response = await api.put(
        `/tasks/${taskId}`,
        { subtasks: updatedSubtasks }
      );

      const updatedTask = formatTask(
        response.data.task || response.data
      );

      setAllTasks((previous) =>
        previous.map((item) =>
          String(item.id) === String(taskId) ? updatedTask : item
        )
      );

      return {
        success: true,
      };
    } catch (error) {
      setAllTasks((previous) =>
        previous.map((item) =>
          String(item.id) === String(taskId) &&
          JSON.stringify(item.subtasks) ===
            JSON.stringify(updatedSubtasks)
            ? {
                ...item,
                subtasks: previousSubtasks,
              }
            : item
        )
      );

      return {
        success: false,
        message: apiMessage(
          error,
          "Unable to update subtask."
        ),
      };
    }
  };

  /* ---------- provider values ---------- */

  return (
    <Ctx.Provider
      value={{
        role,
        me,
        socket,
        employees,
        tasks,
        visibleTasks,
        activity,

        authLoading,
        employeesLoading,
        employeesError,
        tasksLoading,
        tasksError,

        reloadEmployees: loadEmployees,
        reloadTasks: loadTasks,

        taskGroups,
        groupsLoading,
        groupsError,
        createTaskGroup,
        reloadTaskGroups: loadTaskGroups,

        groupProjects: visibleGroupProjects,
        allGroupProjects: groupProjects,
        projectsLoading,
        projectsError,
        projectEmployees,
        createGroupProject,
        linkGroupProject,

        getGroupProjectById,
        getProjectById: getGroupProjectById,

        reloadGroupProjects: loadGroupProjects,
        reloadProjectEmployees: loadProjectEmployees,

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
        updateTask,
        deleteTask,
        moveTask,
        updateTeamTaskStatus,
        toggleSubtask,
        canEdit,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

/* ---------- useApp hook ---------- */

export function useApp() {
  const ctx = useContext(Ctx);

  if (!ctx) {
    throw new Error(
      "useApp must be used inside AppProvider"
    );
  }

  return ctx;
}

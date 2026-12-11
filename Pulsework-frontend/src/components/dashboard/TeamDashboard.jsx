import { useEffect, useState } from "react";
import {
  Users,
  CheckCircle2,
  Circle,
  ArrowLeft,
  Loader2,
  Plus,
  X,
  CalendarDays,
  ClipboardList,
  FileText,
  Upload,
  Download,
  MessageCircle,
  Trash2,
  Pencil,
  Clock,
  FolderKanban,
  Link2,
} from "lucide-react";

import { useApp } from "./AppContext";
import api from "../../config/api";

function getProjectFromResponse(data) {
  return (
    data?.project ||
    data?.data?.project ||
    data?.data ||
    data ||
    null
  );
}

function getProjectsFromResponse(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.projects)) return data.projects;
  if (Array.isArray(data?.data?.projects)) return data.data.projects;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function getId(value) {
  if (!value) return "";

  if (typeof value === "object") {
    return String(value._id || value.id || "");
  }

  return String(value);
}

function getProjectTaskGroupId(project) {
  return getId(
    project?.taskGroupId ||
      project?.taskGroup?._id ||
      project?.taskGroup?.id
  );
}

function getUniqueSortedIds(list) {
  return [
    ...new Set(
      (Array.isArray(list) ? list : [])
        .map(getId)
        .filter(Boolean)
    ),
  ].sort();
}

function hasSameMemberIds(projectMembers, groupMembers) {
  const projectIds = getUniqueSortedIds(projectMembers);
  const groupIds = getUniqueSortedIds(groupMembers);

  if (projectIds.length < 2 || projectIds.length !== groupIds.length) {
    return false;
  }

  return projectIds.every((id, index) => id === groupIds[index]);
}

const TASK_STATUSES = [
  { value: "todo", label: "To Do" },
  { value: "inprogress", label: "In Progress" },
  { value: "review", label: "In Review" },
  { value: "done", label: "Completed" },
];

function normalizeStatus(status) {
  const value = String(status || "todo")
    .toLowerCase()
    .replace(/[\s_-]/g, "");

  if (["inprogress", "progress", "working"].includes(value)) {
    return "inprogress";
  }

  if (["review", "inreview"].includes(value)) {
    return "review";
  }

  if (["done", "completed", "complete"].includes(value)) {
    return "done";
  }

  return "todo";
}

export default function TeamDashboard({ group, onBack }) {
  const groupKey = group?._id || group?.id || "no-group";

  return (
    <TeamDashboardContent
      key={groupKey}
      group={group}
      onBack={onBack}
    />
  );
}

function TeamDashboardContent({ group, onBack }) {
  const {
    employees = [],
    role,
    me,
    createGroupProject,
    linkGroupProject,
    reloadGroupProjects,
  } = useApp();

  const initialGroupId = group?._id || group?.id || "";

  const [activeTab, setActiveTab] = useState("tasks");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loadingProject, setLoadingProject] = useState(true);

  const [resolvedProjectId, setResolvedProjectId] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [linkedProjects, setLinkedProjects] = useState([]);
  const [unlinkedProjects, setUnlinkedProjects] = useState([]);
  const [needsProjectSetup, setNeedsProjectSetup] = useState(false);

  const [setupName, setSetupName] = useState(() => group?.name || "");
  const [setupDescription, setSetupDescription] = useState("");
  const [setupDueDate, setSetupDueDate] = useState("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [linkProjectId, setLinkProjectId] = useState("");
  const [linkingProject, setLinkingProject] = useState(false);
  const [setupError, setSetupError] = useState("");

  const [projectData, setProjectData] = useState(group || null);
  const [milestones, setMilestones] = useState(group?.milestones || []);
  const [teamTasks, setTeamTasks] = useState(group?.teamTasks || []);

  const [showTaskForm, setShowTaskForm] = useState(false);
  const [savingTask, setSavingTask] = useState(false);
  const [taskFilter, setTaskFilter] = useState("all");
  const [editingTaskId, setEditingTaskId] = useState("");

  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    priority: "medium",
    status: "todo",
    dueDate: "",
    assignedTo: [],
  });

  // PROJECT REPORT STATE
  const [reports, setReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [uploadingReport, setUploadingReport] = useState(false);
  const [selectedReport, setSelectedReport] = useState(null);
  const [reportFile, setReportFile] = useState(null);

  // AI ASSISTANT STATE
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [aiError, setAiError] = useState("");
  const [askingAI, setAskingAI] = useState(false);

  const isManager = role === "manager";
  const myId = String(me?._id || me?.id || "");

  const explicitProjectId = getId(
    group?.projectId ||
      group?.project?._id ||
      group?.project?.id
  );
  const linkedTaskGroupId = getId(
    group?.taskGroupId ||
      group?.taskGroup?._id ||
      group?.taskGroup?.id
  );
  const groupName = group?.name || "";
  const groupType = group?.type || "";
  const isProjectObject =
    String(groupType).toLowerCase() === "group" ||
    Boolean(linkedTaskGroupId) ||
    Boolean(explicitProjectId);
  const groupMemberSignature = getUniqueSortedIds(group?.members).join(",");

  // LOAD PROJECT
  useEffect(() => {
    let cancelled = false;

    const loadProject = async () => {
      if (!initialGroupId) {
        setError("Project information is missing.");
        setLoadingProject(false);
        return;
      }

      setLoadingProject(true);
      setError("");
      setSetupError("");
      setNeedsProjectSetup(false);
      setResolvedProjectId("");

      try {
        /*
          IMPORTANT ID DIFFERENCE:

          TaskGroup._id = ID of the task group.
          Project._id   = ID of the actual group project.

          Never use a TaskGroup ID directly as a Project ID.
        */

        const selectedObjectId = String(initialGroupId);

        /*
          If this object is already a group Project,
          its own ID is the real Project ID.

          If this object is a TaskGroup, its own ID
          must be used only for taskGroupId matching.
        */

        const directProjectId =
          selectedProjectId ||
          explicitProjectId ||
          (isProjectObject ? selectedObjectId : "");

        let matchedProject = null;
        let taskGroupMatches = [];
        let unlinkedGroupProjects = [];

        // STEP 1: Try direct lookup only with a real Project ID.
        if (directProjectId) {
          try {
            const directResponse = await api.get(
              `/projects/${encodeURIComponent(directProjectId)}`
            );

            const directProject = getProjectFromResponse(
              directResponse.data
            );

            const returnedId = getId(
              directProject?._id || directProject?.id
            );

            if (
              directProject &&
              returnedId === directProjectId &&
              (
                !directProject.type ||
                String(directProject.type).toLowerCase() === "group"
              )
            ) {
              matchedProject = directProject;
            }
          } catch (directError) {
            console.warn(
              "Direct project lookup failed. Trying project list.",
              directError
            );
          }
        }

        // STEP 2: Fetch projects when opened via TaskGroup or when direct lookup missed.
        if (!matchedProject || !isProjectObject) {
          const listResponse = await api.get("/projects");
          const projects = getProjectsFromResponse(
            listResponse.data
          );

          const groupProjects = projects.filter((project) => {
            return (
              !project.type ||
              String(project.type).toLowerCase() === "group"
            );
          });

          unlinkedGroupProjects = groupProjects.filter(
            (project) => !getProjectTaskGroupId(project)
          );

          const possibleTaskGroupIds = [
            !isProjectObject ? selectedObjectId : "",
            linkedTaskGroupId,
          ].filter(Boolean);

          taskGroupMatches = groupProjects.filter((project) => {
            const projectTaskGroupId = getProjectTaskGroupId(project);
            return (
              projectTaskGroupId &&
              possibleTaskGroupIds.includes(projectTaskGroupId)
            );
          });

          // STEP 3: Match using the actual Project ID.
          if (!matchedProject && directProjectId) {
            matchedProject = groupProjects.find((project) => {
              return (
                getId(project._id || project.id) ===
                directProjectId
              );
            });
          }

          // STEP 4: Match using the TaskGroup ID.
          if (!matchedProject && taskGroupMatches.length > 0) {
            matchedProject = taskGroupMatches[0];
          }

          // STEP 5: Fallback for legacy unlinked projects matching by unique name or exact member set.
          if (!matchedProject && !isProjectObject) {
            if (groupName) {
              const targetName = String(groupName)
                .trim()
                .toLowerCase();

              const nameMatches = unlinkedGroupProjects.filter(
                (project) =>
                  String(project.name || "")
                    .trim()
                    .toLowerCase() === targetName
              );

              if (nameMatches.length === 1) {
                matchedProject = nameMatches[0];
              }
            }

            if (!matchedProject && groupMemberSignature) {
              const groupMemberIds = groupMemberSignature.split(",");
              const memberMatches = unlinkedGroupProjects.filter((project) =>
                hasSameMemberIds(project.members, groupMemberIds)
              );

              if (memberMatches.length === 1) {
                matchedProject = memberMatches[0];
              }
            }
          }

          if (!matchedProject) {
            if (isProjectObject) {
              throw new Error("Unable to load this Group Project.");
            }

            if (cancelled) return;

            setLinkedProjects([]);
            setUnlinkedProjects(unlinkedGroupProjects);
            setLinkProjectId(
              unlinkedGroupProjects[0]
                ? getId(
                    unlinkedGroupProjects[0]._id ||
                      unlinkedGroupProjects[0].id
                  )
                : ""
            );
            setNeedsProjectSetup(true);
            setProjectData(null);
            setMilestones([]);
            setTeamTasks([]);
            return;
          }
        }

        // STEP 6: Get the actual MongoDB Project ID.
        const actualProjectId = getId(
          matchedProject._id || matchedProject.id
        );

        if (!actualProjectId) {
          throw new Error(
            "The matched project does not contain a valid MongoDB ID."
          );
        }

        // STEP 7: Fetch complete project details.
        const projectResponse = await api.get(
          `/projects/${encodeURIComponent(actualProjectId)}`
        );

        const project = getProjectFromResponse(
          projectResponse.data
        );

        if (!project || !getId(project._id || project.id)) {
          throw new Error(
            "The backend did not return valid project details."
          );
        }

        if (cancelled) return;

        setNeedsProjectSetup(false);
        setLinkedProjects(taskGroupMatches);
        setUnlinkedProjects(unlinkedGroupProjects);
        setResolvedProjectId(actualProjectId);
        setProjectData(project);

        setMilestones(
          Array.isArray(project.milestones)
            ? project.milestones
            : []
        );

        setTeamTasks(
          Array.isArray(project.teamTasks)
            ? project.teamTasks
            : []
        );
      } catch (err) {
        if (!cancelled) {
          console.error("Project loading error:", err);

          setError(
            err.response?.data?.message ||
              err.message ||
              "Unable to load this project."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingProject(false);
        }
      }
    };

    loadProject();

    return () => {
      cancelled = true;
    };
  }, [
    initialGroupId,
    explicitProjectId,
    linkedTaskGroupId,
    groupName,
    groupType,
    isProjectObject,
    selectedProjectId,
    groupMemberSignature,
  ]);

  // LOAD PROJECT REPORTS
  const loadReports = async () => {
    if (!resolvedProjectId) return;

    setLoadingReports(true);

    try {
      const response = await api.get(
        `/project-reports/${encodeURIComponent(resolvedProjectId)}`
      );

      const files =
        response.data?.reports ||
        response.data?.files ||
        [];

      setReports(Array.isArray(files) ? files : []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load project reports."
      );
    } finally {
      setLoadingReports(false);
    }
  };

  // AUTOMATICALLY LOAD REPORTS WHEN PROJECT IS READY
  useEffect(() => {
    if (!resolvedProjectId) return;

    let cancelled = false;

    const fetchReports = async () => {
      try {
        setLoadingReports(true);

        const response = await api.get(
          `/project-reports/${encodeURIComponent(resolvedProjectId)}`
        );

        if (cancelled) return;

        const data = response.data;

        const files = data?.reports || data?.files || [];

        setReports(Array.isArray(files) ? files : []);
      } catch (err) {
        if (cancelled) return;

        console.error("Failed to load project reports:", err);
        setReports([]);
      } finally {
        if (!cancelled) {
          setLoadingReports(false);
        }
      }
    };

    fetchReports();

    return () => {
      cancelled = true;
    };
  }, [resolvedProjectId]);

  if (!group) return null;

  const currentProject = projectData || group;

  // TEAM MEMBERS
  const members = (currentProject.members || [])
    .map((member) => {
      const id = getId(member);

      return (
        employees.find(
          (employee) =>
            String(employee._id || employee.id) === id
        ) || (typeof member === "object" ? member : null)
      );
    })
    .filter(Boolean);

  // TASK PROGRESS
  const completedTasks = teamTasks.filter(
    (task) => normalizeStatus(task.status) === "done"
  ).length;

  const todoTasks = teamTasks.filter(
    (task) => normalizeStatus(task.status) === "todo"
  );

  const inProgressTasks = teamTasks.filter(
    (task) => normalizeStatus(task.status) === "inprogress"
  );

  const reviewTasks = teamTasks.filter(
    (task) => normalizeStatus(task.status) === "review"
  );

  const completedTaskList = teamTasks.filter(
    (task) => normalizeStatus(task.status) === "done"
  );

  const progress = teamTasks.length
    ? Math.round((completedTasks / teamTasks.length) * 100)
    : 0;

  const updateForm = (field, value) => {
    setTaskForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const toggleAssignee = (employeeId) => {
    setTaskForm((previous) => {
      const exists = previous.assignedTo.includes(employeeId);

      return {
        ...previous,
        assignedTo: exists
          ? previous.assignedTo.filter((id) => id !== employeeId)
          : [...previous.assignedTo, employeeId],
      };
    });
  };

  // REFRESH PROJECT
  const refreshProject = async () => {
    if (!resolvedProjectId) {
      throw new Error("The confirmed project ID is missing.");
    }

    const response = await api.get(
      `/projects/${encodeURIComponent(resolvedProjectId)}`
    );

    const project = getProjectFromResponse(response.data);

    if (!project || !getId(project._id || project.id)) {
      throw new Error("Unable to retrieve the updated project.");
    }

    setProjectData(project);

    setMilestones(
      Array.isArray(project.milestones)
        ? project.milestones
        : []
    );

    setTeamTasks(
      Array.isArray(project.teamTasks)
        ? project.teamTasks
        : []
    );

    return project;
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const isTaskOverdue = (task) =>
    normalizeStatus(task.status) !== "done" &&
    Boolean(task.dueDate) &&
    String(task.dueDate).slice(0, 10) < todayStr;

  const filteredTeamTasks = teamTasks.filter((task) => {
    if (taskFilter === "all") return true;
    if (taskFilter === "overdue") return isTaskOverdue(task);
    return normalizeStatus(task.status) === taskFilter;
  });

  // CREATE OR UPDATE TEAM TASK
  const saveTeamTask = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!resolvedProjectId) {
      setError("The correct project ID is not available yet.");
      return;
    }

    if (!taskForm.title.trim()) {
      setError("Please enter a task title.");
      return;
    }

    if (!taskForm.assignedTo.length) {
      setError("Please assign this task to at least one team member.");
      return;
    }

    setSavingTask(true);

    try {
      const payload = {
        title: taskForm.title.trim(),
        description: taskForm.description.trim(),
        priority: taskForm.priority,
        status: taskForm.status || "todo",
        dueDate: taskForm.dueDate || "",
        assignedTo: taskForm.assignedTo,
      };

      if (editingTaskId) {
        await api.put(
          `/projects/${encodeURIComponent(resolvedProjectId)}/tasks/${encodeURIComponent(editingTaskId)}`,
          payload
        );
      } else {
        await api.post(
          `/projects/${encodeURIComponent(resolvedProjectId)}/tasks`,
          payload
        );
      }

      await refreshProject();

      setTaskForm({
        title: "",
        description: "",
        priority: "medium",
        status: "todo",
        dueDate: "",
        assignedTo: [],
      });

      setEditingTaskId("");
      setShowTaskForm(false);
      setSuccess(
        editingTaskId
          ? "Team task updated successfully."
          : "Team task created and assigned successfully."
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to save team task."
      );
    } finally {
      setSavingTask(false);
    }
  };

  const startEditTask = (task) => {
    setEditingTaskId(String(task._id || task.id));
    setTaskForm({
      title: task.title || "",
      description: task.description || "",
      priority: String(task.priority || "medium").toLowerCase(),
      status: normalizeStatus(task.status),
      dueDate: task.dueDate ? String(task.dueDate).slice(0, 10) : "",
      assignedTo: (task.assignedTo || []).map(getId).filter(Boolean),
    });
    setShowTaskForm(true);
    setError("");
    setSuccess("");
  };

  // UPDATE TASK STATUS
  const updateTaskStatus = async (task, status) => {
    const taskId = task._id || task.id;

    if (!taskId || !resolvedProjectId) {
      setError("Task ID or project ID is missing.");
      return;
    }

    setBusyId(String(taskId));
    setError("");
    setSuccess("");

    try {
      await api.patch(
        `/projects/${encodeURIComponent(resolvedProjectId)}/tasks/${encodeURIComponent(taskId)}/status`,
        { status }
      );

      await refreshProject();

      setSuccess("Task status updated successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to update task status."
      );
    } finally {
      setBusyId("");
    }
  };

  // UPDATE MILESTONE
  const toggleMilestone = async (milestone) => {
    if (isManager) return;

    const milestoneId = milestone._id || milestone.id;

    if (!milestoneId || !resolvedProjectId) {
      setError("Milestone ID or project ID is missing.");
      return;
    }

    setBusyId(String(milestoneId));
    setError("");
    setSuccess("");

    try {
      await api.patch(
        `/projects/${encodeURIComponent(resolvedProjectId)}/milestones/${encodeURIComponent(milestoneId)}`
      );

      await refreshProject();

      setSuccess("Milestone progress updated.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to update milestone."
      );
    } finally {
      setBusyId("");
    }
  };

  // GET ASSIGNEE NAMES
  const getAssigneeNames = (task) => {
    return (task.assignedTo || [])
      .map((person) => {
        const id = getId(person);

        const found = members.find(
          (member) =>
            String(member._id || member.id) === id
        );

        return (
          found?.name ||
          (typeof person === "object" ? person.name : null) ||
          "Team member"
        );
      })
      .join(", ");
  };

  // CHECK WHETHER CURRENT USER CAN UPDATE TASK
  const canUpdateTask = (task) => {
    if (isManager) return true;

    return (task.assignedTo || []).some((person) => {
      return getId(person) === myId;
    });
  };

  // UPLOAD PROJECT REPORT
  const uploadProjectReport = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const fileInput =
      event.currentTarget.elements.namedItem("reportFile");

    const actualFile = fileInput?.files?.[0] || reportFile;

    if (!actualFile) {
      setError("Please select a report file.");
      return;
    }

    if (!resolvedProjectId) {
      setError(
        "Project ID is not available. Please wait for the project to load."
      );
      return;
    }

    const allowedExtensions = [
      ".pdf",
      ".doc",
      ".docx",
      ".txt",
    ];

    const fileName = actualFile.name.toLowerCase();

    if (
      !allowedExtensions.some((extension) =>
        fileName.endsWith(extension)
      )
    ) {
      setError("Please upload a PDF, DOC, DOCX or TXT file.");
      return;
    }

    const formData = new FormData();

    formData.append("file", actualFile, actualFile.name);

    setUploadingReport(true);

    try {
      const uploadRes = await api.post(
        `/project-reports/${encodeURIComponent(resolvedProjectId)}`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );

      setReportFile(null);

      if (fileInput) {
        fileInput.value = "";
      }

      await loadReports();

      const chunks = uploadRes.data?.indexing?.chunksStored;
      setSuccess(
        chunks
          ? `Project report uploaded and indexed in Pinecone (${chunks} chunks).`
          : "Project report uploaded successfully."
      );
    } catch (err) {
      console.error("Project report upload error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to upload the report. Please check the backend."
      );
    } finally {
      setUploadingReport(false);
    }
  };

  // DELETE PROJECT REPORT
  const deleteProjectReport = async (report) => {
    const reportId = report._id || report.id;
    if (!reportId || !resolvedProjectId) return;

    if (!window.confirm(`Delete report "${report.originalName}"?`)) {
      return;
    }

    setBusyId(String(reportId));
    setError("");
    setSuccess("");

    try {
      await api.delete(
        `/project-reports/${encodeURIComponent(resolvedProjectId)}/${encodeURIComponent(reportId)}`
      );

      if (String(selectedReport?._id || selectedReport?.id) === String(reportId)) {
        setSelectedReport(null);
        setAnswer("");
        setQuestion("");
        setAiError("");
      }

      await loadReports();
      setSuccess("Project report deleted successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to delete the report."
      );
    } finally {
      setBusyId("");
    }
  };

  // CREATE OR LINK GROUP PROJECT FOR THIS TASK GROUP
  const applyLoadedProject = (project) => {
    const projectId = getId(project?._id || project?.id);
    if (!project || !projectId) return;

    setNeedsProjectSetup(false);
    setResolvedProjectId(projectId);
    setSelectedProjectId(projectId);
    setProjectData(project);
    setMilestones(
      Array.isArray(project.milestones) ? project.milestones : []
    );
    setTeamTasks(
      Array.isArray(project.teamTasks) ? project.teamTasks : []
    );
    setLinkedProjects((previous) => [
      project,
      ...previous.filter((item) => getId(item._id || item.id) !== projectId),
    ]);
    setUnlinkedProjects((previous) =>
      previous.filter((item) => getId(item._id || item.id) !== projectId)
    );
  };

  const handleCreateLinkedProject = async (event) => {
    event.preventDefault();
    if (!isManager || creatingProject) return;

    setSetupError("");
    setError("");
    setSuccess("");

    const trimmedName = String(setupName || "").trim();
    if (trimmedName.length < 3) {
      setSetupError("Project name must contain at least 3 characters.");
      return;
    }

    const memberIds = getUniqueSortedIds(group?.members);
    if (memberIds.length < 2) {
      setSetupError(
        "This Task Group must have at least 2 members to create a Group Project."
      );
      return;
    }

    setCreatingProject(true);

    try {
      let createdProject = null;

      if (typeof createGroupProject === "function") {
        const result = await createGroupProject({
          name: trimmedName,
          description: setupDescription.trim(),
          type: "group",
          taskGroupId: initialGroupId,
          memberIds,
          dueDate: setupDueDate || "",
        });

        if (!result?.success || !result.project) {
          throw new Error(
            result?.message || "Unable to create Group Project."
          );
        }

        createdProject = result.project;
      } else {
        const response = await api.post("/projects", {
          name: trimmedName,
          description: setupDescription.trim(),
          type: "group",
          taskGroupId: initialGroupId,
          memberIds,
          dueDate: setupDueDate || "",
        });
        createdProject = getProjectFromResponse(response.data);
      }

      const newProjectId = getId(createdProject?._id || createdProject?.id);
      if (!newProjectId) {
        throw new Error("The server did not return the created project ID.");
      }

      const detailRes = await api.get(
        `/projects/${encodeURIComponent(newProjectId)}`
      );
      const fullProject =
        getProjectFromResponse(detailRes.data) || createdProject;

      applyLoadedProject(fullProject);
      setSetupDescription("");
      setSetupDueDate("");
      setSuccess("Group Project created and linked to this Task Group.");

      if (typeof reloadGroupProjects === "function") {
        await reloadGroupProjects();
      }
    } catch (err) {
      setSetupError(
        err.response?.data?.message ||
          err.message ||
          "Unable to create Group Project."
      );
    } finally {
      setCreatingProject(false);
    }
  };

  const handleLinkExistingProject = async (event) => {
    event.preventDefault();
    if (!isManager || linkingProject || !linkProjectId) return;

    setSetupError("");
    setError("");
    setSuccess("");
    setLinkingProject(true);

    try {
      let linked = null;

      if (typeof linkGroupProject === "function") {
        const result = await linkGroupProject(linkProjectId, initialGroupId);
        if (!result?.success) {
          throw new Error(result?.message || "Unable to link Group Project.");
        }
        linked = result.project;
      } else {
        const response = await api.put(
          `/projects/${encodeURIComponent(linkProjectId)}`,
          { taskGroupId: initialGroupId }
        );
        linked = getProjectFromResponse(response.data);
      }

      const detailRes = await api.get(
        `/projects/${encodeURIComponent(linkProjectId)}`
      );
      const fullProject = getProjectFromResponse(detailRes.data) || linked;

      if (!fullProject) {
        throw new Error("Unable to load the linked Group Project.");
      }

      applyLoadedProject(fullProject);
      setSuccess("Group Project linked to this Task Group.");

      if (typeof reloadGroupProjects === "function") {
        await reloadGroupProjects();
      }
    } catch (err) {
      setSetupError(
        err.response?.data?.message ||
          err.message ||
          "Unable to link Group Project."
      );
    } finally {
      setLinkingProject(false);
    }
  };

  // ASK REPORT AI
  const askReportAI = async (event) => {
    event.preventDefault();

    if (!selectedReport || !question.trim()) {
      setAiError("Select a report and enter your question.");
      return;
    }

    setAskingAI(true);
    setAnswer("");
    setAiError("");
    setError("");

    try {
      const response = await api.post(
        `/project-reports/${encodeURIComponent(resolvedProjectId)}/ask`,
        {
          reportId: selectedReport._id || selectedReport.id,
          question: question.trim(),
        }
      );

      if (!response.data?.success && response.data?.message) {
        throw new Error(response.data.message);
      }

      setAnswer(
        response.data?.answer ||
          response.data?.message ||
          "The AI did not return an answer."
      );
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        "Unable to get an AI answer.";
      setAiError(msg);
      setError(msg);
    } finally {
      setAskingAI(false);
    }
  };

  // TASK STATUS CARD
  const renderTaskStatusCard = (title, tasks, icon, color) => (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="d-muted text-sm">{title}</p>
        {icon}
      </div>

      <p className={`serif mt-3 text-4xl font-semibold ${color}`}>
        {tasks.length}
      </p>
    </div>
  );

  // TASK LIST FOR MY PROGRESS
  const renderProgressTasks = (tasks, title, emptyText) => (
    <div className="space-y-3">
      <h3 className="font-semibold">{title}</h3>

      {tasks.length === 0 ? (
        <p className="d-muted rounded-xl bg-white/5 p-4 text-sm">
          {emptyText}
        </p>
      ) : (
        tasks.map((task) => {
          const id = task._id || task.id;
          const status = normalizeStatus(task.status);

          return (
            <div
              key={id}
              className="rounded-xl bg-white/5 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{task.title}</p>

                  <p className="d-muted mt-1 text-sm">
                    {task.description || "No description provided."}
                  </p>

                  <p className="d-muted mt-2 text-xs">
                    Assigned: {getAssigneeNames(task) || "Not assigned"}
                  </p>
                </div>

                <span className="d-tag">
                  {
                    TASK_STATUSES.find(
                      (item) => item.value === status
                    )?.label
                  }
                </span>
              </div>
            </div>
          );
        })
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={onBack} className="d-btn-ghost">
          <ArrowLeft size={16} />
          {isProjectObject ? "Back to Group Projects" : "Back to Task Groups"}
        </button>

        {!isProjectObject && linkedProjects.length > 1 && (
          <div className="flex items-center gap-2">
            <label className="d-muted text-xs">Active Project:</label>
            <select
              value={resolvedProjectId}
              onChange={(event) => setSelectedProjectId(event.target.value)}
              className="rounded-xl border border-white/10 bg-[#21142d] px-3 py-2 text-sm text-white outline-none"
            >
              {linkedProjects.map((proj) => {
                const pid = getId(proj._id || proj.id);
                return (
                  <option key={pid} value={pid}>
                    {proj.name}
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* PROJECT HEADER */}
      <section className="d-panel p-6 md:p-8">
        <p className="text-xs tracking-[0.25em] text-[#d98aab]">
          TEAM WORKSPACE
        </p>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="serif text-4xl font-semibold">
              {currentProject.name || currentProject.title}
            </h1>

            <p className="d-muted mt-2">
              {currentProject.description ||
                "Collaborative workspace for your team."}
            </p>
          </div>

          <span className="d-tag">
            {currentProject.status || "In Progress"}
          </span>
        </div>

        <div className="mt-7 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-white/5 p-5">
            <p className="d-muted text-sm">Team Members</p>

            <p className="serif mt-2 text-4xl font-semibold">
              {members.length}
            </p>
          </div>

          <div className="rounded-2xl bg-white/5 p-5">
            <p className="d-muted text-sm">Team Tasks</p>

            <p className="serif mt-2 text-4xl font-semibold">
              {teamTasks.length}
            </p>
          </div>

          <div className="rounded-2xl bg-white/5 p-5">
            <p className="d-muted text-sm">Progress</p>

            <p className="serif mt-2 text-4xl font-semibold">
              {progress}%
            </p>
          </div>
        </div>

        <div className="mt-6">
          <div className="mb-2 flex justify-between text-sm">
            <span className="d-muted">Project completion</span>
            <span>{progress}%</span>
          </div>

          <div className="h-3 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#b8386d] to-[#ff4d9d] transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </section>

      {/* TEAM MEMBERS */}
      <section className="d-panel p-6">
        <div className="mb-5 flex items-center gap-2">
          <Users size={20} className="text-[#f3b7d3]" />

          <h2 className="serif text-2xl font-semibold">
            Team Members
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((member) => (
            <div
              key={member._id || member.id}
              className="rounded-2xl bg-white/5 p-4"
            >
              <p className="font-semibold">{member.name}</p>

              <p className="d-muted mt-1 text-xs">
                {member.employeeId || member.id}
              </p>

              <p className="mt-2 text-sm text-[#d98aab]">
                {member.skills?.join(" · ") ||
                  member.role ||
                  "Team Member"}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* PROJECT WORKSPACE OR SETUP */}
      {needsProjectSetup && !loadingProject ? (
        <section className="d-panel space-y-6 p-6">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-fuchsia-500/15 p-3">
              <FolderKanban size={22} className="text-fuchsia-300" />
            </div>
            <div>
              <h2 className="serif text-2xl font-semibold">
                {isManager
                  ? "Link or Create a Group Project"
                  : "No Group Project Linked Yet"}
              </h2>
              <p className="d-muted mt-1 text-sm">
                {isManager
                  ? `Create a Group Project for "${group.name}" right here${
                      unlinkedProjects.length > 0
                        ? " or link an existing unlinked project"
                        : ""
                    } to manage team tasks, progress, and project reports.`
                  : `Your manager has not created or linked a Group Project for "${group.name}" yet. Once a project is linked, team tasks, progress, and reports will appear here.`}
              </p>
            </div>
          </div>

          {setupError && (
            <p className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-300">
              {setupError}
            </p>
          )}

          {isManager && (
            <div className="grid gap-6 lg:grid-cols-2">
              <form
                onSubmit={handleCreateLinkedProject}
                className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5"
              >
                <div className="flex items-center gap-2">
                  <Plus size={18} className="text-[#f3b7d3]" />
                  <h3 className="serif text-xl font-semibold">
                    Create Group Project
                  </h3>
                </div>

                <div>
                  <label className="mb-2 block text-sm">Project Name</label>
                  <input
                    type="text"
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    placeholder="Enter project name"
                    required
                    minLength={3}
                    disabled={creatingProject}
                    className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none focus:border-fuchsia-400"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm">Description</label>
                  <textarea
                    rows={2}
                    value={setupDescription}
                    onChange={(e) => setSetupDescription(e.target.value)}
                    placeholder="Describe the project goals..."
                    disabled={creatingProject}
                    className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none focus:border-fuchsia-400"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm">Due Date</label>
                  <input
                    type="date"
                    value={setupDueDate}
                    onChange={(e) => setSetupDueDate(e.target.value)}
                    min={new Date().toISOString().split("T")[0]}
                    disabled={creatingProject}
                    className="w-full rounded-xl border border-white/10 bg-[#21142d] px-4 py-3 text-white outline-none focus:border-fuchsia-400"
                  />
                </div>

                <p className="d-muted text-xs">
                  All {members.length} members of {group.name} will be added
                  automatically.
                </p>

                <button
                  type="submit"
                  disabled={creatingProject || members.length < 2}
                  className="d-btn disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creatingProject ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Plus size={16} />
                  )}
                  {creatingProject
                    ? "Creating Project..."
                    : "Create & Open Project"}
                </button>
              </form>

              {unlinkedProjects.length > 0 && (
                <form
                  onSubmit={handleLinkExistingProject}
                  className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5"
                >
                  <div className="flex items-center gap-2">
                    <Link2 size={18} className="text-[#f3b7d3]" />
                    <h3 className="serif text-xl font-semibold">
                      Link Existing Project
                    </h3>
                  </div>

                  <p className="d-muted text-sm">
                    These Group Projects do not have a Task Group linked yet.
                    Select one to link it to {group.name}.
                  </p>

                  <div>
                    <label className="mb-2 block text-sm">
                      Unlinked Group Projects
                    </label>
                    <select
                      value={linkProjectId}
                      onChange={(e) => setLinkProjectId(e.target.value)}
                      disabled={linkingProject}
                      className="w-full rounded-xl border border-white/10 bg-[#21142d] px-4 py-3 text-white outline-none focus:border-fuchsia-400"
                    >
                      {unlinkedProjects.map((proj) => {
                        const pid = getId(proj._id || proj.id);
                        return (
                          <option key={pid} value={pid}>
                            {proj.name}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={linkingProject || !linkProjectId}
                    className="d-btn disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {linkingProject ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Link2 size={16} />
                    )}
                    {linkingProject ? "Linking..." : "Link Selected Project"}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      ) : (
      <section className="d-panel p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="serif text-2xl font-semibold">
            Project Workspace
          </h2>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveTab("tasks")}
              className={
                activeTab === "tasks" ? "d-btn" : "d-btn-ghost"
              }
            >
              Tasks
            </button>

            <button
              onClick={() => setActiveTab("milestones")}
              className={
                activeTab === "milestones" ? "d-btn" : "d-btn-ghost"
              }
            >
              My Progress
            </button>

            <button
              onClick={() => setActiveTab("reports")}
              className={
                activeTab === "reports" ? "d-btn" : "d-btn-ghost"
              }
            >
              Project Reports
            </button>
          </div>
        </div>

        {error && (
          <p className="mb-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {success && (
          <p className="mb-4 rounded-xl bg-green-500/10 p-3 text-sm text-green-300">
            {success}
          </p>
        )}

        {/* TASKS TAB */}
        {activeTab === "tasks" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {[
                  { key: "all", label: `All (${teamTasks.length})` },
                  { key: "todo", label: `To Do (${todoTasks.length})` },
                  { key: "inprogress", label: `In Progress (${inProgressTasks.length})` },
                  { key: "review", label: `In Review (${reviewTasks.length})` },
                  { key: "done", label: `Completed (${completedTaskList.length})` },
                  {
                    key: "overdue",
                    label: `Overdue (${teamTasks.filter(isTaskOverdue).length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setTaskFilter(tab.key)}
                    className={
                      taskFilter === tab.key
                        ? "d-btn !px-3 !py-1.5 text-xs"
                        : "d-btn-ghost !px-3 !py-1.5 text-xs"
                    }
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {isManager && (
                <button
                  onClick={() => {
                    if (showTaskForm) {
                      setEditingTaskId("");
                      setTaskForm({
                        title: "",
                        description: "",
                        priority: "medium",
                        status: "todo",
                        dueDate: "",
                        assignedTo: [],
                      });
                    }
                    setShowTaskForm((value) => !value);
                    setError("");
                    setSuccess("");
                  }}
                  className="d-btn"
                >
                  {showTaskForm ? (
                    <X size={16} />
                  ) : (
                    <Plus size={16} />
                  )}

                  {showTaskForm ? "Close" : "Add Team Task"}
                </button>
              )}
            </div>

            {showTaskForm && isManager && (
              <form
                onSubmit={saveTeamTask}
                className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5"
              >
                <h3 className="serif text-xl font-semibold">
                  {editingTaskId ? "Edit Team Task" : "Create a Team Task"}
                </h3>

                <div>
                  <label className="mb-2 block text-sm">
                    Task title
                  </label>

                  <input
                    className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none"
                    placeholder="Example: Design the login page"
                    value={taskForm.title}
                    onChange={(e) =>
                      updateForm("title", e.target.value)
                    }
                    required
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm">
                    Description
                  </label>

                  <textarea
                    className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none"
                    rows="3"
                    placeholder="Describe what the team member needs to do..."
                    value={taskForm.description}
                    onChange={(e) =>
                      updateForm("description", e.target.value)
                    }
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-2 block text-sm">
                      Priority
                    </label>

                    <select
                      className="w-full rounded-xl border border-white/10 bg-[#21142d] px-4 py-3 text-white"
                      value={taskForm.priority}
                      onChange={(e) =>
                        updateForm("priority", e.target.value)
                      }
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm">
                      Status
                    </label>

                    <select
                      className="w-full rounded-xl border border-white/10 bg-[#21142d] px-4 py-3 text-white"
                      value={taskForm.status}
                      onChange={(e) =>
                        updateForm("status", e.target.value)
                      }
                    >
                      {TASK_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm">
                      Due date
                    </label>

                    <input
                      type="date"
                      className="w-full rounded-xl border border-white/10 bg-[#21142d] px-4 py-3 text-white"
                      value={taskForm.dueDate}
                      onChange={(e) =>
                        updateForm("dueDate", e.target.value)
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm">
                    Assign team members
                  </label>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {members.map((member) => {
                      const id = String(member._id || member.id);
                      const selected =
                        taskForm.assignedTo.includes(id);

                      return (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-3 rounded-xl bg-black/20 p-3"
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleAssignee(id)}
                          />

                          <span>
                            <span className="block text-sm font-medium">
                              {member.name}
                            </span>

                            <span className="d-muted text-xs">
                              {member.employeeId || ""}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={
                    savingTask ||
                    loadingProject ||
                    !resolvedProjectId
                  }
                  className="d-btn"
                >
                  {savingTask ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Plus size={16} />
                  )}

                  {savingTask
                    ? editingTaskId
                      ? "Saving..."
                      : "Creating..."
                    : editingTaskId
                      ? "Save Changes"
                      : "Create Team Task"}
                </button>
              </form>
            )}

            {loadingProject ? (
              <div className="flex items-center justify-center gap-2 py-8">
                <Loader2
                  size={20}
                  className="animate-spin text-[#d98aab]"
                />

                <p className="d-muted">
                  Loading project tasks...
                </p>
              </div>
            ) : filteredTeamTasks.length === 0 ? (
              <div className="py-8 text-center">
                <ClipboardList
                  size={32}
                  className="mx-auto mb-3 text-[#d98aab]"
                />

                <p className="d-muted">
                  {teamTasks.length === 0
                    ? "No team tasks have been assigned yet."
                    : "No tasks match the selected filter."}
                </p>

                {isManager && teamTasks.length === 0 && (
                  <p className="d-muted mt-1 text-xs">
                    Click Add Team Task to create the first task.
                  </p>
                )}
              </div>
            ) : (
              filteredTeamTasks.map((task) => {
                const id = task._id || task.id;
                const busy = busyId === String(id);
                const canUpdate = canUpdateTask(task);
                const status = normalizeStatus(task.status);
                const overdue = isTaskOverdue(task);

                return (
                  <div
                    key={id}
                    className="rounded-2xl bg-white/5 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">
                          {task.title}
                        </p>

                        <p className="d-muted mt-2 text-sm">
                          {task.description ||
                            "No description provided."}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {isManager && (
                          <button
                            type="button"
                            onClick={() => startEditTask(task)}
                            className="d-btn-ghost !px-2.5 !py-1 text-xs"
                            title="Edit or reassign task"
                          >
                            <Pencil size={13} />
                            Edit
                          </button>
                        )}
                        <span className="d-tag">
                          {
                            TASK_STATUSES.find(
                              (item) => item.value === status
                            )?.label
                          }
                        </span>
                      </div>
                    </div>

                    <div className="d-muted mt-3 flex flex-wrap gap-4 text-xs">
                      <span>
                        Assigned:{" "}
                        {getAssigneeNames(task) || "Not assigned"}
                      </span>

                      <span>
                        Priority: {task.priority || "medium"}
                      </span>

                      {task.dueDate && (
                        <span
                          className={`flex items-center gap-1 ${
                            overdue ? "font-semibold text-[#fca5a5]" : ""
                          }`}
                        >
                          <CalendarDays size={13} />
                          {String(task.dueDate).slice(0, 10)}
                          {overdue && " (overdue)"}
                        </span>
                      )}
                    </div>

                    {canUpdate && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {TASK_STATUSES.map((item) => (
                          <button
                            key={item.value}
                            disabled={
                              busy || status === item.value
                            }
                            onClick={() =>
                              updateTaskStatus(task, item.value)
                            }
                            className={
                              status === item.value
                                ? "d-btn"
                                : "d-btn-ghost"
                            }
                          >
                            {busy && status !== item.value && (
                              <Loader2
                                size={14}
                                className="animate-spin"
                              />
                            )}

                            {item.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* MY PROGRESS TAB */}
        {activeTab === "milestones" && (
          <div className="space-y-6">
            <div>
              <h3 className="serif text-2xl font-semibold">
                Team Task Progress
              </h3>

              <p className="d-muted mt-2 text-sm">
                Track the progress of tasks assigned to your Group Project.
                When a team member updates a task, the progress is updated here.
              </p>
            </div>

            {loadingProject ? (
              <div className="flex items-center justify-center gap-2 py-8">
                <Loader2 size={20} className="animate-spin" />
                <span className="d-muted">
                  Loading progress...
                </span>
              </div>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {renderTaskStatusCard(
                    "To Do",
                    todoTasks,
                    <Circle size={20} className="text-gray-400" />,
                    "text-gray-300"
                  )}

                  {renderTaskStatusCard(
                    "In Progress",
                    inProgressTasks,
                    <Clock size={20} className="text-yellow-400" />,
                    "text-yellow-400"
                  )}

                  {renderTaskStatusCard(
                    "In Review",
                    reviewTasks,
                    <ClipboardList size={20} className="text-blue-400" />,
                    "text-blue-400"
                  )}

                  {renderTaskStatusCard(
                    "Completed",
                    completedTaskList,
                    <CheckCircle2
                      size={20}
                      className="text-green-400"
                    />,
                    "text-green-400"
                  )}
                </div>

                <div className="rounded-2xl bg-white/5 p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="font-semibold">
                      Overall Completion
                    </h3>

                    <span className="font-semibold">
                      {progress}%
                    </span>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#b8386d] to-[#ff4d9d] transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>

                  <p className="d-muted mt-3 text-xs">
                    {completedTasks} of {teamTasks.length} tasks completed.
                  </p>
                </div>

                {teamTasks.length === 0 ? (
                  <p className="d-muted rounded-xl bg-white/5 p-5 text-center">
                    No team tasks have been assigned to this project yet.
                  </p>
                ) : (
                  <div className="space-y-5">
                    {renderProgressTasks(
                      inProgressTasks,
                      "Currently In Progress",
                      "No tasks are currently in progress."
                    )}

                    {renderProgressTasks(
                      todoTasks,
                      "Tasks To Do",
                      "There are no pending tasks."
                    )}

                    {renderProgressTasks(
                      reviewTasks,
                      "Tasks In Review",
                      "There are no tasks waiting for review."
                    )}

                    {renderProgressTasks(
                      completedTaskList,
                      "Completed Tasks",
                      "No tasks have been completed yet."
                    )}
                  </div>
                )}

                {milestones.length > 0 && (
                  <div className="space-y-3 border-t border-white/10 pt-5">
                    <h3 className="font-semibold">
                      Project Milestones
                    </h3>

                    {milestones.map((milestone) => {
                      const id = milestone._id || milestone.id;

                      const completed = Boolean(
                        milestone.done || milestone.completed
                      );

                      const busy = busyId === String(id);

                      return (
                        <div
                          key={id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/5 p-4"
                        >
                          <div className="flex items-center gap-3">
                            {completed ? (
                              <CheckCircle2
                                size={22}
                                className="text-green-400"
                              />
                            ) : (
                              <Circle
                                size={22}
                                className="text-[#d98aab]"
                              />
                            )}

                            <div>
                              <p className="font-semibold">
                                {milestone.text ||
                                  milestone.title ||
                                  milestone.name}
                              </p>

                              <p className="d-muted text-xs">
                                {completed
                                  ? "Completed"
                                  : "Pending"}
                              </p>
                            </div>
                          </div>

                          {!isManager && (
                            <button
                              className="d-btn"
                              disabled={busy}
                              onClick={() =>
                                toggleMilestone(milestone)
                              }
                            >
                              {busy ? (
                                <Loader2
                                  size={15}
                                  className="animate-spin"
                                />
                              ) : (
                                <CheckCircle2 size={15} />
                              )}

                              {completed ? "Undo" : "Complete"}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* PROJECT REPORTS TAB */}
        {activeTab === "reports" && (
          <div className="space-y-6">
            <div>
              <div className="flex items-center gap-2">
                <FileText
                  size={20}
                  className="text-[#f3b7d3]"
                />

                <h3 className="serif text-xl font-semibold">
                  Group Project Reports
                </h3>
              </div>

              <p className="d-muted mt-2 text-sm">
                Reports uploaded for this project are available to its team members.
              </p>
            </div>

            {isManager && (
              <form
                onSubmit={uploadProjectReport}
                className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5"
              >
                <h4 className="font-semibold">
                  Upload Project Report
                </h4>

                <input
                  name="reportFile"
                  type="file"
                  accept=".pdf,.doc,.docx,.txt"
                  onChange={(event) =>
                    setReportFile(
                      event.target.files?.[0] || null
                    )
                  }
                  className="block w-full text-sm text-gray-300 file:mr-4 file:rounded-xl file:border-0 file:bg-[#a52d67] file:px-4 file:py-2 file:text-white"
                />

                {reportFile && (
                  <p className="d-muted text-xs">
                    Selected: {reportFile.name}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={
                    uploadingReport || !resolvedProjectId
                  }
                  className="d-btn"
                >
                  {uploadingReport ? (
                    <Loader2
                      size={16}
                      className="animate-spin"
                    />
                  ) : (
                    <Upload size={16} />
                  )}

                  {uploadingReport
                    ? "Uploading..."
                    : "Upload Report"}
                </button>
              </form>
            )}

            <div className="space-y-3">
              <h4 className="font-semibold">
                Available Reports
              </h4>

              {loadingReports ? (
                <div className="flex items-center gap-2 py-5">
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />

                  <span className="d-muted text-sm">
                    Loading reports...
                  </span>
                </div>
              ) : reports.length === 0 ? (
                <p className="d-muted rounded-xl bg-white/5 p-5 text-center text-sm">
                  No project reports have been uploaded yet.
                </p>
              ) : (
                reports.map((report) => {
                  const id = report._id || report.id;

                  return (
                    <div
                      key={id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/5 p-4"
                    >
                      <div className="flex items-center gap-3">
                        <FileText
                          size={22}
                          className="text-[#d98aab]"
                        />

                        <div>
                          <p className="font-medium">
                            {report.originalName ||
                              report.filename ||
                              "Project report"}
                          </p>

                          <p className="d-muted text-xs">
                            {report.createdAt
                              ? new Date(
                                  report.createdAt
                                ).toLocaleDateString()
                              : "Uploaded report"}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedReport(report);
                            setAnswer("");
                            setAiError("");
                            setQuestion("");
                          }}
                          className="d-btn-ghost"
                        >
                          <MessageCircle size={15} />
                          Ask AI
                        </button>

                        {report.url && (
                          <a
                            href={report.url}
                            target="_blank"
                            rel="noreferrer"
                            className="d-btn-ghost"
                          >
                            <Download size={15} />
                            Open
                          </a>
                        )}

                        {isManager && (
                          <button
                            type="button"
                            onClick={() => deleteProjectReport(report)}
                            disabled={busyId === String(id)}
                            className="d-btn-ghost text-red-300 hover:text-red-200"
                            title="Delete report"
                          >
                            <Trash2 size={15} />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {selectedReport && (
              <div className="space-y-4 rounded-2xl border border-[#d98aab]/30 bg-white/5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      Report AI Assistant
                    </p>

                    <p className="d-muted mt-1 text-xs">
                      Report:{" "}
                      {selectedReport.originalName ||
                        "Selected report"}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedReport(null);
                      setAnswer("");
                      setQuestion("");
                    }}
                    className="d-btn-ghost"
                  >
                    <X size={16} />
                    Close
                  </button>
                </div>

                <p className="d-muted text-sm">
                  Ask questions about this report. The assistant will answer
                  using the uploaded report content.
                </p>

                <form
                  onSubmit={askReportAI}
                  className="space-y-3"
                >
                  <textarea
                    rows="3"
                    value={question}
                    onChange={(e) =>
                      setQuestion(e.target.value)
                    }
                    placeholder="Ask something about this report..."
                    className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none"
                  />

                  <button
                    type="submit"
                    disabled={
                      askingAI || !question.trim()
                    }
                    className="d-btn"
                  >
                    {askingAI ? (
                      <Loader2
                        size={16}
                        className="animate-spin"
                      />
                    ) : (
                      <MessageCircle size={16} />
                    )}

                    {askingAI
                      ? "Thinking..."
                      : "Ask Assistant"}
                  </button>
                </form>

                {aiError && (
                  <p className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-300">
                    {aiError}
                  </p>
                )}

                {answer && (
                  <div className="whitespace-pre-wrap rounded-xl bg-black/20 p-4 text-sm leading-7">
                    {answer}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
      )}
    </div>
  );
}

import { useNavigate } from "react-router-dom";
import { useMemo, useState } from "react";
import {
  FolderKanban,
  RefreshCw,
  Users,
  CalendarDays,
  Plus,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

import { useApp } from "./AppContext";

export default function GroupProjects() {
  const {
    role,
    taskGroups = [],
    groupProjects = [],
    projectsLoading,
    projectsError,
    createGroupProject,
    reloadGroupProjects,
    reloadTaskGroups,
  } = useApp();

  const navigate = useNavigate();

  const isManager =
    String(role || "").toLowerCase() === "manager";

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const availableGroups = useMemo(
    () => (Array.isArray(taskGroups) ? taskGroups : []),
    [taskGroups]
  );

  const safeProjects = useMemo(
    () => (Array.isArray(groupProjects) ? groupProjects : []),
    [groupProjects]
  );

  const selectedGroup = availableGroups.find(
    (group) =>
      String(group._id || group.id) === String(selectedGroupId)
  );

  // Get employee ID from different member formats.
  const getMemberId = (member) => {
    if (!member) return null;

    if (typeof member === "string") {
      return member;
    }

    return (
      member._id ||
      member.id ||
      member.employee?._id ||
      member.employee?.id ||
      null
    );
  };

  // Get unique employee IDs from a task group.
  const getGroupMembers = (group) => {
    if (!group) return [];

    const members =
      group.members ||
      group.memberIds ||
      group.employees ||
      [];

    if (!Array.isArray(members)) return [];

    return [
      ...new Set(
        members
          .map(getMemberId)
          .filter(Boolean)
          .map(String)
      ),
    ];
  };

  // Get project MongoDB ID.
  const getProjectId = (project) => {
    if (!project || typeof project !== "object") {
      return "";
    }

    return String(
      project._id ||
        project.id ||
        project.projectId ||
        ""
    ).trim();
  };

  // Validate MongoDB ObjectId.
  const isValidProjectId = (id) => {
    if (
      !id ||
      id === "PROJECT_ID" ||
      id === "undefined" ||
      id === "null"
    ) {
      return false;
    }

    return /^[a-fA-F0-9]{24}$/.test(id);
  };

  // Create group project.
  const handleCreateProject = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!isManager) {
      setError("Only managers can create Group Projects.");
      return;
    }

    if (saving) return;

    if (!name.trim()) {
      setError("Please enter a project name.");
      return;
    }

    if (name.trim().length < 3) {
      setError("Project name must contain at least 3 characters.");
      return;
    }

    if (!selectedGroupId || !selectedGroup) {
      setError("Please select an existing Task Group.");
      return;
    }

    const memberIds = getGroupMembers(selectedGroup);

    if (memberIds.length < 2) {
      setError(
        "The selected Task Group must contain at least 2 employees."
      );
      return;
    }

    try {
      setSaving(true);

      const result = await createGroupProject({
        name: name.trim(),
        description: description.trim(),
        type: "group",
        taskGroupId: selectedGroupId,
        memberIds,
        dueDate: dueDate || "",
      });

      // IMPORTANT: Check the returned result.
      // createGroupProject may return success:false without throwing.
      if (!result || result.success !== true) {
        setError(
          result?.message ||
            "Unable to create Group Project."
        );
        return;
      }

      setName("");
      setDescription("");
      setDueDate("");
      setSelectedGroupId("");

      if (reloadGroupProjects) {
        await reloadGroupProjects();
      }

      setSuccess(
        result.message ||
          "Group Project created successfully!"
      );
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to create Group Project."
      );
    } finally {
      setSaving(false);
    }
  };

  // Refresh groups and projects.
  const refreshData = async () => {
    if (refreshing) return;

    setError("");
    setSuccess("");
    setRefreshing(true);

    try {
      if (reloadTaskGroups) {
        await reloadTaskGroups();
      }

      if (reloadGroupProjects) {
        await reloadGroupProjects();
      }

      setSuccess("Projects refreshed successfully.");
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to refresh projects."
      );
    } finally {
      setRefreshing(false);
    }
  };

  const getProjectMemberCount = (project) => {
    return Array.isArray(project.members)
      ? project.members.length
      : 0;
  };

  const formatDate = (date) => {
    if (!date) return null;

    const parsed = new Date(date);

    if (Number.isNaN(parsed.getTime())) {
      return null;
    }

    return parsed.toLocaleDateString();
  };

  const getStatusStyle = (status) => {
    switch (String(status || "").toLowerCase()) {
      case "completed":
        return "bg-green-500/10 text-green-300";

      case "inprogress":
      case "in progress":
        return "bg-blue-500/10 text-blue-300";

      case "review":
        return "bg-amber-500/10 text-amber-300";

      default:
        return "bg-fuchsia-500/10 text-fuchsia-300";
    }
  };

  const formatStatus = (status) => {
    if (!status) return "Planning";

    return String(status)
      .replace(/([A-Z])/g, " $1")
      .replace(/^./, (letter) => letter.toUpperCase());
  };

  // Open selected project workspace.
  const openProject = (project) => {
    const projectId = getProjectId(project);

    console.log("Selected project:", project);
    console.log("Project ID:", projectId);

    if (!isValidProjectId(projectId)) {
      console.error(
        "Invalid MongoDB project ID:",
        project
      );

      setError(
        "This project does not have a valid MongoDB ID. Refresh the projects and try again."
      );

      return;
    }

    setError("");
    navigate(`/project/${encodeURIComponent(projectId)}`);
  };

  return (
    <div className="space-y-6">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FolderKanban
              size={25}
              className="text-fuchsia-300"
            />

            <h2 className="text-2xl font-bold text-white">
              Group Projects
            </h2>
          </div>

          <p className="mt-1 text-sm text-white/60">
            Manage and view projects assigned to your teams.
          </p>
        </div>

        <button
          type="button"
          onClick={refreshData}
          disabled={refreshing}
          className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={refreshing ? "animate-spin" : ""}
          />

          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {/* MANAGER CREATE FORM */}

      {isManager && (
        <form
          onSubmit={handleCreateProject}
          className="space-y-5 rounded-2xl border border-white/10 bg-white/[0.04] p-5"
        >
          <div className="flex items-center gap-2">
            <Plus
              size={20}
              className="text-fuchsia-300"
            />

            <h3 className="text-lg font-semibold text-white">
              Create Group Project
            </h3>
          </div>

          {/* PROJECT NAME */}

          <div>
            <label className="mb-2 block text-sm font-medium text-white/70">
              Project Name
            </label>

            <input
              type="text"
              value={name}
              onChange={(event) =>
                setName(event.target.value)
              }
              placeholder="Enter project name"
              required
              minLength={3}
              disabled={saving}
              className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none transition placeholder:text-white/30 focus:border-fuchsia-400"
            />
          </div>

          {/* DESCRIPTION */}

          <div>
            <label className="mb-2 block text-sm font-medium text-white/70">
              Description
            </label>

            <textarea
              value={description}
              onChange={(event) =>
                setDescription(event.target.value)
              }
              placeholder="Enter project description"
              rows={3}
              disabled={saving}
              className="w-full resize-y rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none transition placeholder:text-white/30 focus:border-fuchsia-400"
            />
          </div>

          {/* SELECT TASK GROUP */}

          <div>
            <label className="mb-2 block text-sm font-medium text-white/70">
              Available Teams
            </label>

            <select
              value={selectedGroupId}
              onChange={(event) =>
                setSelectedGroupId(event.target.value)
              }
              required
              disabled={saving}
              className="w-full rounded-xl border border-white/10 bg-[#21142f] px-4 py-3 text-white outline-none focus:border-fuchsia-400"
            >
              <option value="">
                Select an existing Task Group
              </option>

              {availableGroups.map((group) => (
                <option
                  key={group._id || group.id}
                  value={group._id || group.id}
                >
                  {group.name}
                </option>
              ))}
            </select>

            {availableGroups.length === 0 && (
              <p className="mt-2 text-sm text-amber-300">
                No teams available. Create a Task Group first.
              </p>
            )}

            {selectedGroup && (
              <div className="mt-3 rounded-xl border border-fuchsia-400/20 bg-fuchsia-500/10 p-4">
                <div className="flex items-center gap-2 text-fuchsia-200">
                  <Users size={18} />

                  <span className="font-semibold">
                    {selectedGroup.name}
                  </span>
                </div>

                <p className="mt-2 text-sm text-white/70">
                  {getGroupMembers(selectedGroup).length} employees
                  will automatically be added to this project:
                </p>

                <div className="mt-2 flex flex-wrap gap-2">
                  {(selectedGroup.members || []).map((member, idx) => {
                    const memberName =
                      typeof member === "object"
                        ? member.name || member.employeeId || "Member"
                        : String(member);
                    const memberSub =
                      typeof member === "object" && member.employeeId
                        ? ` (${member.employeeId})`
                        : "";
                    return (
                      <span
                        key={getMemberId(member) || idx}
                        className="rounded-full border border-fuchsia-300/30 bg-black/20 px-3 py-1 text-xs text-fuchsia-100"
                      >
                        {memberName}
                        {memberSub}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* DUE DATE */}

          <div>
            <label className="mb-2 block text-sm font-medium text-white/70">
              Due Date
            </label>

            <input
              type="date"
              value={dueDate}
              onChange={(event) =>
                setDueDate(event.target.value)
              }
              min={new Date().toISOString().split("T")[0]}
              disabled={saving}
              className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none focus:border-fuchsia-400"
            />
          </div>

          {/* ERROR */}

          {error && (
            <div className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-300">
              {error}
            </div>
          )}

          {/* SUCCESS */}

          {success && (
            <div className="flex items-center gap-2 rounded-xl border border-green-400/20 bg-green-500/10 p-3 text-sm text-green-300">
              <CheckCircle2 size={17} />
              {success}
            </div>
          )}

          {/* SUBMIT */}

          <button
            type="submit"
            disabled={
              saving || availableGroups.length === 0
            }
            className="flex items-center justify-center gap-2 rounded-xl bg-fuchsia-600 px-6 py-3 font-semibold text-white transition hover:bg-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <>
                <RefreshCw
                  size={17}
                  className="animate-spin"
                />
                Creating Project...
              </>
            ) : (
              <>
                <Plus size={18} />
                Create Group Project
              </>
            )}
          </button>
        </form>
      )}

      {/* EMPLOYEE INFORMATION */}

      {!isManager && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2 text-white">
            <Users
              size={19}
              className="text-fuchsia-300"
            />

            <h3 className="font-semibold">
              Your Team Projects
            </h3>
          </div>

          <p className="mt-2 text-sm text-white/60">
            You can view and work on Group Projects assigned to
            your team. Project creation is managed by your manager.
          </p>
        </div>
      )}

      {/* PROJECT LOADING */}

      {projectsLoading ? (
        <div className="py-12 text-center text-white/60">
          <RefreshCw
            size={25}
            className="mx-auto mb-3 animate-spin"
          />

          Loading Group Projects...
        </div>
      ) : (
        <>
          {/* PROJECT ERROR */}

          {projectsError && (
            <div className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">
              {String(projectsError)}
            </div>
          )}

          {/* NO PROJECTS */}

          {safeProjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center">
              <FolderKanban
                size={40}
                className="mx-auto mb-3 text-white/40"
              />

              <h3 className="font-semibold text-white">
                No Group Projects Yet
              </h3>

              <p className="mt-2 text-sm text-white/50">
                {isManager
                  ? "Create a project and assign an existing Task Group."
                  : "Your manager has not assigned a Group Project to your team yet."}
              </p>
            </div>
          ) : (

            /* PROJECT CARDS */

            <div className="grid gap-5 md:grid-cols-2">
              {safeProjects.map((project, index) => {
                const projectId = getProjectId(project);
                const linkedGroup = availableGroups.find(
                  (group) =>
                    String(group._id || group.id) ===
                    String(project.taskGroupId || "")
                );

                const progress = Math.max(
                  0,
                  Math.min(
                    100,
                    Number(project.progress || 0)
                  )
                );

                return (
                  <button
                    type="button"
                    key={projectId || `project-${index}`}
                    onClick={() => openProject(project)}
                    className="w-full rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-left transition hover:-translate-y-1 hover:border-fuchsia-400/50 hover:bg-fuchsia-500/[0.06] focus:outline-none focus:ring-2 focus:ring-fuchsia-400/50"
                  >
                    {/* CARD HEADER */}

                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-fuchsia-500/10 p-3">
                          <FolderKanban
                            size={21}
                            className="text-fuchsia-300"
                          />
                        </div>

                        <div>
                          <h3 className="font-semibold text-white">
                            {project.name}
                          </h3>

                          <p className="mt-1 text-xs text-white/40">
                            {linkedGroup
                              ? `Group Project · ${linkedGroup.name}`
                              : "Group Project · Unlinked"}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`rounded-full px-3 py-1 text-xs ${getStatusStyle(
                          project.status
                        )}`}
                      >
                        {formatStatus(project.status)}
                      </span>
                    </div>

                    {/* DESCRIPTION */}

                    <p className="mt-4 min-h-10 text-sm leading-6 text-white/60">
                      {project.description ||
                        "No project description provided."}
                    </p>

                    {/* PROGRESS */}

                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="text-white/60">
                          Project Progress
                        </span>

                        <span className="font-semibold text-fuchsia-200">
                          {progress}%
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-fuchsia-500 transition-all"
                          style={{
                            width: `${progress}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* PROJECT DETAILS */}

                    <div className="mt-5 flex flex-wrap gap-4 border-t border-white/10 pt-4 text-xs text-white/60">
                      <span className="flex items-center gap-2">
                        <Users size={15} />

                        {getProjectMemberCount(project)} Members
                      </span>

                      {formatDate(project.dueDate) && (
                        <span className="flex items-center gap-2">
                          <CalendarDays size={15} />

                          Due: {formatDate(project.dueDate)}
                        </span>
                      )}
                    </div>

                    {/* CREATED BY */}

                    {project.createdBy && (
                      <p className="mt-3 text-xs text-white/40">
                        Created by:{" "}
                        {typeof project.createdBy === "object"
                          ? project.createdBy.name || "Manager"
                          : "Manager"}
                      </p>
                    )}

                    {/* OPEN WORKSPACE */}

                    <div className="mt-4 flex items-center justify-end gap-2 border-t border-white/10 pt-4 text-sm font-semibold text-fuchsia-300">
                      Open Project Workspace

                      <ArrowRight size={17} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

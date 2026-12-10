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

  const isManager =
    String(role || "").toLowerCase() === "manager";

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [selectedGroupId, setSelectedGroupId] = useState("");
const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const availableGroups = useMemo(
    () => (Array.isArray(taskGroups) ? taskGroups : []),
    [taskGroups]
  );

  const selectedGroup = availableGroups.find(
    (group) =>
      String(group._id || group.id) ===
      String(selectedGroupId)
  );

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

  const handleCreateProject = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!isManager) {
      setError("Only managers can create Group Projects.");
      return;
    }

    if (!name.trim()) {
      setError("Please enter a project name.");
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

      await createGroupProject({
        name: name.trim(),
        description: description.trim(),
        type: "group",
        taskGroupId: selectedGroupId,
        memberIds,
        dueDate: dueDate || null,
      });

      setName("");
      setDescription("");
      setDueDate("");
      setSelectedGroupId("");

      setSuccess("Group Project created successfully!");

      if (reloadGroupProjects) {
        await reloadGroupProjects();
      }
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

  const refreshData = async () => {
    setError("");

    try {
      if (reloadTaskGroups) {
        await reloadTaskGroups();
      }

      if (reloadGroupProjects) {
        await reloadGroupProjects();
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Unable to refresh projects."
      );
    }
  };

  const getProjectId = (project) =>
    project._id || project.id;

  const getProjectMemberCount = (project) =>
    Array.isArray(project.members)
      ? project.members.length
      : 0;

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

  // OPEN PROJECT WORKSPACE
  const openProject = (project) => {
    const projectId = getProjectId(project);

    if (!projectId) {
      console.error("Project ID is missing:", project);
      return;
    }

    navigate(`/project/${projectId}`);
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
          className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-white transition hover:bg-white/10"
        >
          <RefreshCw size={16} />
          Refresh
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
              className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none transition placeholder:text-white/30 focus:border-fuchsia-400"
            />
          </div>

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
              className="w-full resize-y rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none transition placeholder:text-white/30 focus:border-fuchsia-400"
            />
          </div>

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
                  will automatically be added to this project.
                </p>
              </div>
            )}
          </div>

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
              className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none focus:border-fuchsia-400"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/20 bg-red-500/10 p-3 text-sm text-red-300">
              {error}
            </div>
          )}

          {success && (
            <div className="flex items-center gap-2 rounded-xl border border-green-400/20 bg-green-500/10 p-3 text-sm text-green-300">
              <CheckCircle2 size={17} />
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || availableGroups.length === 0}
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
          {projectsError && (
            <div className="rounded-xl bg-red-500/10 p-3 text-sm text-red-300">
              {String(projectsError)}
            </div>
          )}

          {groupProjects.length === 0 ? (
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
            <div className="grid gap-5 md:grid-cols-2">
              {groupProjects.map((project) => {
                const progress = Math.max(
                  0,
                  Math.min(100, Number(project.progress || 0))
                );

                return (
                  <button
                    type="button"
                    key={getProjectId(project)}
                    onClick={() => openProject(project)}
                    className="w-full rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-left transition hover:-translate-y-1 hover:border-fuchsia-400/50 hover:bg-fuchsia-500/[0.06] focus:outline-none focus:ring-2 focus:ring-fuchsia-400/50"
                  >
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
                            Group Project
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

                    <p className="mt-4 min-h-10 text-sm leading-6 text-white/60">
                      {project.description ||
                        "No project description provided."}
                    </p>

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

                    {project.createdBy && (
                      <p className="mt-3 text-xs text-white/40">
                        Created by:{" "}
                        {typeof project.createdBy === "object"
                          ? project.createdBy.name || "Manager"
                          : "Manager"}
                      </p>
                    )}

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

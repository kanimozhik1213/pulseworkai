
import { useState } from "react";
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
} from "lucide-react";
import { useApp } from "./AppContext";
import api from "../../config/api";
import TeamActivity from "./TeamActivity";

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
  const { employees = [], role, me } = useApp();

  const [activeTab, setActiveTab] = useState("tasks");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [milestones, setMilestones] = useState(group?.milestones || []);
  const [teamTasks, setTeamTasks] = useState(group?.teamTasks || []);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [savingTask, setSavingTask] = useState(false);

  const [taskForm, setTaskForm] = useState({
    title: "",
    description: "",
    priority: "medium",
    dueDate: "",
    assignedTo: [],
  });

  if (!group) return null;

  const groupId = group._id || group.id;
  const isManager = role === "manager";
  const myId = String(me?._id || me?.id || "");

  const members = (group.members || [])
    .map((member) => {
      const id = String(
        typeof member === "object"
          ? member._id || member.id
          : member
      );

      return (
        employees.find(
          (employee) =>
            String(employee._id || employee.id) === id
        ) ||
        (typeof member === "object" ? member : null)
      );
    })
    .filter(Boolean);

  const completedTasks = teamTasks.filter(
    (task) => task.status === "done"
  ).length;

  const completedMilestones = milestones.filter(
    (milestone) => milestone.done || milestone.completed
  ).length;

  const taskProgress = teamTasks.length
    ? Math.round((completedTasks / teamTasks.length) * 100)
    : 0;

  const milestoneProgress = milestones.length
    ? Math.round(
        (completedMilestones / milestones.length) * 100
      )
    : 0;

  const progress = teamTasks.length
    ? taskProgress
    : milestoneProgress;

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

  const createTeamTask = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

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
      const response = await api.post(
        `/projects/${groupId}/tasks`,
        {
          title: taskForm.title.trim(),
          description: taskForm.description.trim(),
          priority: taskForm.priority,
          dueDate: taskForm.dueDate,
          assignedTo: taskForm.assignedTo,
        }
      );

      const project = response.data?.project;
      const newTasks = project?.teamTasks;

      if (Array.isArray(newTasks)) {
        setTeamTasks(newTasks);
      } else if (response.data?.task) {
        setTeamTasks((previous) => [
          response.data.task,
          ...previous,
        ]);
      } else {
        const refreshed = await api.get(`/projects/${groupId}`);
        setTeamTasks(refreshed.data?.project?.teamTasks || []);
      }

      setTaskForm({
        title: "",
        description: "",
        priority: "medium",
        dueDate: "",
        assignedTo: [],
      });

      setShowTaskForm(false);
      setSuccess("Team task created and assigned successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to create team task. Please check the backend task route."
      );
    } finally {
      setSavingTask(false);
    }
  };

  const updateTaskStatus = async (task, status) => {
    const taskId = task._id || task.id;
    setBusyId(String(taskId));
    setError("");
    setSuccess("");

    try {
      const response = await api.patch(
        `/projects/${groupId}/tasks/${taskId}/status`,
        { status }
      );

      const updatedTasks = response.data?.project?.teamTasks;

      if (Array.isArray(updatedTasks)) {
        setTeamTasks(updatedTasks);
      } else if (response.data?.task) {
        setTeamTasks((previous) =>
          previous.map((item) =>
            String(item._id || item.id) === String(taskId)
              ? response.data.task
              : item
          )
        );
      } else {
        const refreshed = await api.get(`/projects/${groupId}`);
        setTeamTasks(refreshed.data?.project?.teamTasks || []);
      }

      setSuccess("Task status updated.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update task status."
      );
    } finally {
      setBusyId("");
    }
  };

  const toggleMilestone = async (milestone) => {
    if (isManager) return;

    const milestoneId = milestone._id || milestone.id;

    if (!milestoneId) {
      setError("Milestone ID is missing.");
      return;
    }

    setBusyId(String(milestoneId));
    setError("");
    setSuccess("");

    try {
      const response = await api.patch(
        `/projects/${groupId}/milestones/${milestoneId}`
      );

      const updated = response.data?.project?.milestones;

      if (Array.isArray(updated)) {
        setMilestones(updated);
      } else {
        setMilestones((previous) =>
          previous.map((item) =>
            String(item._id || item.id) === String(milestoneId)
              ? {
                  ...item,
                  done: !(item.done || item.completed),
                }
              : item
          )
        );
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update milestone. Please try again."
      );
    } finally {
      setBusyId("");
    }
  };

  const getAssigneeNames = (task) => {
    const assigned = task.assignedTo || [];

    return assigned
      .map((person) => {
        const id = String(
          typeof person === "object"
            ? person._id || person.id
            : person
        );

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

  const canUpdateTask = (task) => {
    if (isManager) return false;

    return (task.assignedTo || []).some((person) => {
      const id = String(
        typeof person === "object"
          ? person._id || person.id
          : person
      );

      return id === myId;
    });
  };

  return (
    <div className="space-y-6">
      <button onClick={onBack} className="d-btn-ghost">
        <ArrowLeft size={16} />
        Back to Group Projects
      </button>

      <section className="d-panel p-6 md:p-8">
        <p className="text-xs tracking-[0.25em] text-[#d98aab]">
          TEAM WORKSPACE
        </p>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="serif text-4xl font-semibold">
              {group.name || group.title}
            </h1>
            <p className="d-muted mt-2">
              {group.description ||
                "Collaborative workspace for your team."}
            </p>
          </div>

          <span className="d-tag">
            {group.status || "In Progress"}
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

      <section className="d-panel p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="serif text-2xl font-semibold">
            Project Workspace
          </h2>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveTab("tasks")}
              className={activeTab === "tasks" ? "d-btn" : "d-btn-ghost"}
            >
              Tasks
            </button>
            <button
              onClick={() => setActiveTab("milestones")}
              className={activeTab === "milestones" ? "d-btn" : "d-btn-ghost"}
            >
              My Progress
            </button>
            <button
              onClick={() => setActiveTab("activity")}
              className={activeTab === "activity" ? "d-btn" : "d-btn-ghost"}
            >
              Team Activity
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

        {activeTab === "tasks" && (
          <div className="space-y-4">
            {isManager && (
              <div className="flex justify-end">
                <button
                  onClick={() => {
                    setShowTaskForm((value) => !value);
                    setError("");
                    setSuccess("");
                  }}
                  className="d-btn"
                >
                  {showTaskForm ? <X size={16} /> : <Plus size={16} />}
                  {showTaskForm ? "Close" : "Add Team Task"}
                </button>
              </div>
            )}

            {showTaskForm && isManager && (
              <form
                onSubmit={createTeamTask}
                className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-5"
              >
                <h3 className="serif text-xl font-semibold">
                  Create a Team Task
                </h3>

                <div>
                  <label className="mb-2 block text-sm">Task title</label>
                  <input
                    className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none"
                    placeholder="Example: Design the login page"
                    value={taskForm.title}
                    onChange={(e) => updateForm("title", e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm">Description</label>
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

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm">Priority</label>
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
                    <label className="mb-2 block text-sm">Due date</label>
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
                      const selected = taskForm.assignedTo.includes(id);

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
                  disabled={savingTask}
                  className="d-btn"
                >
                  {savingTask ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Plus size={16} />
                  )}
                  Create Team Task
                </button>
              </form>
            )}

            {teamTasks.length === 0 ? (
              <div className="py-8 text-center">
                <ClipboardList
                  size={32}
                  className="mx-auto mb-3 text-[#d98aab]"
                />
                <p className="d-muted">
                  No team tasks have been assigned yet.
                </p>
                {isManager && (
                  <p className="d-muted mt-1 text-xs">
                    Click Add Team Task to create the first task.
                  </p>
                )}
              </div>
            ) : (
              teamTasks.map((task) => {
                const id = task._id || task.id;
                const busy = busyId === String(id);
                const canUpdate = canUpdateTask(task);

                return (
                  <div
                    key={id}
                    className="rounded-2xl bg-white/5 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold">{task.title}</p>
                        <p className="d-muted mt-2 text-sm">
                          {task.description || "No description provided."}
                        </p>
                      </div>
                      <span className="d-tag">{task.status}</span>
                    </div>

                    <div className="d-muted mt-3 flex flex-wrap gap-4 text-xs">
                      <span>
                        Assigned: {getAssigneeNames(task) || "Not assigned"}
                      </span>
                      <span>Priority: {task.priority || "medium"}</span>
                      {task.dueDate && (
                        <span className="flex items-center gap-1">
                          <CalendarDays size={13} />
                          {task.dueDate}
                        </span>
                      )}
                    </div>

                    {canUpdate && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {[
                          ["todo", "To Do"],
                          ["inprogress", "In Progress"],
                          ["review", "In Review"],
                          ["done", "Completed"],
                        ].map(([value, label]) => (
                          <button
                            key={value}
                            disabled={busy || task.status === value}
                            onClick={() => updateTaskStatus(task, value)}
                            className={
                              task.status === value
                                ? "d-btn"
                                : "d-btn-ghost"
                            }
                          >
                            {busy && task.status !== value ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : null}
                            {label}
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

        {activeTab === "milestones" && (
          <div className="space-y-4">
            <p className="d-muted text-sm">
              Complete your project milestones here. Other team members
              will see the updated project progress.
            </p>

            {milestones.length === 0 ? (
              <p className="d-muted py-8 text-center">
                No milestones have been added to this project yet.
              </p>
            ) : (
              milestones.map((milestone) => {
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
                        <Circle size={22} className="text-[#d98aab]" />
                      )}
                      <div>
                        <p className="font-semibold">
                          {milestone.text || milestone.title || milestone.name}
                        </p>
                        <p className="d-muted text-xs">
                          {completed ? "Completed" : "Pending"}
                        </p>
                      </div>
                    </div>

                    {!isManager && (
                      <button
                        className="d-btn"
                        disabled={busy}
                        onClick={() => toggleMilestone(milestone)}
                      >
                        {busy ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <CheckCircle2 size={15} />
                        )}
                        {completed ? "Undo" : "Complete"}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === "activity" && (
          <TeamActivity groupId={groupId} />
        )}
      </section>
    </div>
  );
}

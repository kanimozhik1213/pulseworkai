
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Plus,
  RefreshCw,
  Layers,
  ArrowUpRight,
} from "lucide-react";
import { useApp } from "./AppContext";

export default function TaskGroups() {
  const {
    role,
    me,
    employees = [],
    taskGroups = [],
    groupProjects = [],
    groupsLoading,
    groupsError,
    createTaskGroup,
    reloadTaskGroups,
  } = useApp();

  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [memberIds, setMemberIds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const getEmployeeId = (employee) =>
    String(employee?._id || employee?.id || "");

  const toggleMember = (id) => {
    setMemberIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    );
    setMessage("");
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setMessage("");

    if (!name.trim()) {
      setMessage("Please enter a group name.");
      return;
    }

    if (memberIds.length < 2) {
      setMessage("Select at least two employees.");
      return;
    }

    setBusy(true);

    try {
      const result = await createTaskGroup({
        name: name.trim(),
        memberIds,
      });

      if (result?.success) {
        setMessage("Task group created successfully!");
        setName("");
        setMemberIds([]);
        await reloadTaskGroups();
      } else {
        setMessage(
          result?.message || "Unable to create task group."
        );
      }
    } catch (error) {
      setMessage(
        error?.response?.data?.message ||
          error?.message ||
          "Unable to create task group."
      );
    } finally {
      setBusy(false);
    }
  };

  const availableEmployees = employees.filter(
    (employee) => employee.accountRole !== "manager"
  );

  const openTeamDashboard = (group) => {
    const groupId = group?._id || group?.id;

    if (!groupId) {
      setMessage("Unable to open this team. Team ID is missing.");
      return;
    }

    navigate(`/team/${groupId}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs tracking-[0.3em] text-[#d98aab]">
            TEAM MANAGEMENT
          </p>

          <h1 className="serif mt-2 text-4xl font-semibold">
            Task Groups
          </h1>

          <p className="d-muted mt-2">
            Create teams and open their collaborative dashboards.
          </p>
        </div>

        <button
          type="button"
          onClick={reloadTaskGroups}
          className="d-btn-ghost"
          disabled={groupsLoading}
        >
          <RefreshCw
            size={16}
            className={groupsLoading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {role === "manager" && (
        <form
          onSubmit={handleCreate}
          className="d-panel space-y-5 p-6"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-pink-500/15 p-3">
              <Plus className="text-pink-300" />
            </div>

            <div>
              <h2 className="serif text-2xl font-semibold">
                Create New Group
              </h2>
              <p className="d-muted text-sm">
                Select employees to create a collaborative team.
              </p>
            </div>
          </div>

          <div>
            <label className="d-label">Group Name</label>
            <input
              className="d-field"
              placeholder="Example: Development Team"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="d-label">
              Select Employees ({memberIds.length} selected)
            </label>

            {availableEmployees.length === 0 ? (
              <p className="d-muted mt-3 text-sm">
                No employees available.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {availableEmployees.map((employee) => {
                  const id = getEmployeeId(employee);
                  const isSelected = memberIds.includes(id);

                  return (
                    <label
                      key={id}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                        isSelected
                          ? "border-pink-400 bg-pink-500/10"
                          : "border-pink-200/15 bg-black/20 hover:border-pink-300/50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleMember(id)}
                        className="h-4 w-4 accent-pink-500"
                      />

                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {employee.name}
                        </p>
                        <p className="d-muted text-xs">
                          {employee.employeeId} · {employee.role}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {message && (
            <p
              className={`text-sm ${
                message.includes("successfully")
                  ? "text-green-300"
                  : "text-pink-300"
              }`}
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || memberIds.length < 2 || !name.trim()}
            className="d-btn disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={16} />
            {busy ? "Creating..." : "Create Task Group"}
          </button>
        </form>
      )}

      {groupsError && (
        <p className="text-sm text-red-300">{groupsError}</p>
      )}

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="serif text-2xl font-semibold">
            {role === "manager" ? "All Task Groups" : "My Groups"}
          </h2>
          <span className="d-muted text-sm">
            {taskGroups.length} teams
          </span>
        </div>

        {groupsLoading ? (
          <p className="d-muted">Loading task groups...</p>
        ) : taskGroups.length === 0 ? (
          <div className="d-panel p-8 text-center">
            <Layers
              size={35}
              className="mx-auto mb-3 text-pink-300"
            />
            <p className="font-semibold">No task groups found</p>
            <p className="d-muted mt-2 text-sm">
              {role === "manager"
                ? "Create your first task group above."
                : "You are not assigned to a task group yet."}
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {taskGroups.map((group) => {
              const groupId = String(group._id || group.id || "");
              const members = group.members || [];
              const currentUserId = String(
                me?._id || me?.id || ""
              );
              const linkedProjects = groupProjects.filter(
                (project) => String(project.taskGroupId || "") === groupId
              );

              return (
                <button
                  type="button"
                  key={groupId}
                  onClick={() => openTeamDashboard(group)}
                  className="d-panel group w-full p-5 text-left transition hover:-translate-y-1 hover:border-pink-400/50"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="rounded-xl bg-purple-500/20 p-3">
                        <Users className="text-purple-300" />
                      </div>

                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-semibold">
                          {group.name}
                        </h3>
                        <p className="d-muted text-xs">
                          {members.length} members
                        </p>
                      </div>
                    </div>

                    <ArrowUpRight
                      size={19}
                      className="shrink-0 text-pink-300 transition group-hover:translate-x-1 group-hover:-translate-y-1"
                    />
                  </div>

                  <div className="mt-5 space-y-2">
                    <p className="d-label">Group Members</p>

                    {members.map((member, index) => {
                      const memberId =
                        typeof member === "object"
                          ? String(member._id || member.id || "")
                          : String(member);

                      const employee = employees.find(
                        (item) => getEmployeeId(item) === memberId
                      );

                      const memberName =
                        typeof member === "object"
                          ? member.name || employee?.name
                          : employee?.name;

                      return (
                        <div
                          key={memberId || index}
                          className="flex items-center justify-between rounded-lg bg-black/20 px-3 py-2"
                        >
                          <span className="text-sm">
                            {memberName || "Group member"}
                          </span>

                          {memberId === currentUserId && (
                            <span className="d-tag">You</span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                    <p className="text-sm text-pink-300">
                      Open Team Dashboard →
                    </p>
                    <span className="text-xs text-white/50">
                      {linkedProjects.length > 0
                        ? `${linkedProjects.length} ${linkedProjects.length === 1 ? "project" : "projects"}`
                        : "Setup project"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

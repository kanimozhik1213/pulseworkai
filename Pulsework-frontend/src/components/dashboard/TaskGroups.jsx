
import { useState } from "react";
import { Users, Plus, RefreshCw, Layers } from "lucide-react";
import { useApp } from "./AppContext";

export default function TaskGroups() {
  const {
    role,
    me,
    employees,
    taskGroups,
    groupsLoading,
    groupsError,
    createTaskGroup,
    reloadTaskGroups,
  } = useApp();

  const [name, setName] = useState("");
  const [memberIds, setMemberIds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const toggleMember = (id) => {
    setMemberIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id]
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setMessage("");

    if (!name.trim()) {
      setMessage("Enter a group name.");
      return;
    }

    if (memberIds.length < 2) {
      setMessage("Select at least two employees.");
      return;
    }

    setBusy(true);

    try {
      const result = await createTaskGroup({
        name,
        memberIds,
      });

      setMessage(result.message);

      if (result.success) {
        setName("");
        setMemberIds([]);
      }
    } catch {
      setMessage("Unable to create task group. Please try again.");
    } finally {
      setBusy(false);
    }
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
            Create and manage teams for collaborative tasks.
          </p>
        </div>

        <button
          type="button"
          onClick={reloadTaskGroups}
          className="d-btn-ghost"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {role === "manager" && (
        <form onSubmit={handleCreate} className="d-panel space-y-5 p-6">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-pink-500/15 p-3">
              <Plus className="text-pink-300" />
            </div>

            <div>
              <h2 className="serif text-2xl font-semibold">
                Create New Group
              </h2>

              <p className="d-muted text-sm">
                Select employees to create a task group.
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
            />
          </div>

          <div>
            <label className="d-label">
              Select Employees ({memberIds.length} selected)
            </label>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {employees
                .filter((employee) => employee.accountRole !== "manager")
                .map((employee) => (
                  <label
                    key={employee.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                      memberIds.includes(employee.id)
                        ? "border-pink-400 bg-pink-500/10"
                        : "border-pink-200/15 bg-black/20"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={memberIds.includes(employee.id)}
                      onChange={() => toggleMember(employee.id)}
                      className="accent-pink-500"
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
                ))}
            </div>
          </div>

          {message && (
            <p className="text-sm text-pink-300">{message}</p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="d-btn"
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
        <h2 className="serif mb-4 text-2xl font-semibold">
          {role === "manager" ? "All Task Groups" : "My Groups"}
        </h2>

        {groupsLoading ? (
          <p className="d-muted">Loading task groups...</p>
        ) : taskGroups.length === 0 ? (
          <div className="d-panel p-8 text-center">
            <Layers size={35} className="mx-auto mb-3 text-pink-300" />

            <p className="font-semibold">No task groups found</p>

            <p className="d-muted mt-2 text-sm">
              {role === "manager"
                ? "Create your first task group above."
                : "You are not assigned to a task group yet."}
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {taskGroups.map((group) => (
              <div key={group.id} className="d-panel p-5">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-purple-500/20 p-3">
                    <Users className="text-purple-300" />
                  </div>

                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-semibold">
                      {group.name}
                    </h3>

                    <p className="d-muted text-xs">
                      {group.members?.length || 0} members
                    </p>
                  </div>
                </div>

                <div className="mt-5 space-y-3">
                  <p className="d-label">Group Members</p>

                  {(group.members || []).map((member, index) => {
                    const memberId =
                      typeof member === "object"
                        ? member._id || member.id
                        : member;

                    const employee = employees.find(
                      (item) => String(item.id) === String(memberId)
                    );

                    const memberName =
                      typeof member === "object"
                        ? member.name
                        : employee?.name;

                    return (
                      <div
                        key={memberId || index}
                        className="flex items-center justify-between rounded-lg bg-black/20 px-3 py-2"
                      >
                        <span className="text-sm">
                          {memberName || "Group member"}
                        </span>

                        {String(memberId) === String(me?.id) && (
                          <span className="d-tag">You</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

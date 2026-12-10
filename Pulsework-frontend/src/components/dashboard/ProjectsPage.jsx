import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Circle,
  FolderKanban,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { useApp } from "./AppContext";
import { Avatar, Modal } from "./ui";
import { relTime } from "./data";
import useProjects from "./useProjects";

const STATUS = {
  planning: { label: "Planning", color: "#f3b7d3" },
  inprogress: { label: "In Progress", color: "#c4b5fd" },
  review: { label: "In Review", color: "#93c5fd" },
  completed: { label: "Completed", color: "#86efac" },
};

function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.planning;

  return (
    <span
      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{
        color: s.color,
        border: `1px solid ${s.color}66`,
        background: `${s.color}1f`,
      }}
    >
      {s.label}
    </span>
  );
}

function TypeTag({ type }) {
  const group = type === "group";

  return (
    <span className="d-tag inline-flex items-center gap-1">
      {group ? <Users size={12} /> : <User size={12} />}
      {group ? "Group" : "Individual"}
    </span>
  );
}

function ProgressBar({ value }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
      <div
        className="h-full rounded-full"
        style={{
          width: `${value}%`,
          background: "linear-gradient(90deg,#b8386d,#ff4d9d)",
          transition: "width .4s ease",
        }}
      />
    </div>
  );
}

function MemberChip({ member }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(243,183,211,.2)] bg-white/5 py-1 pl-1 pr-3 text-xs">
      <Avatar
        name={member.name || "?"}
        size={22}
        imageUrl={member.profileImage?.url || ""}
      />
      {member.name}
    </span>
  );
}

/* ---------- pick employees: dropdown (individual) or checkboxes (group) ---------- */
function MemberPicker({ staff, type, value, onChange }) {
  if (type === "individual") {
    return (
      <select
        className="d-field"
        value={value[0] || ""}
        onChange={(e) => onChange(e.target.value ? [e.target.value] : [])}
      >
        <option value="">Select employee</option>
        {staff.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
    );
  }

  const toggle = (id) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <div className="max-h-48 space-y-1 overflow-y-auto rounded-2xl border border-[rgba(243,183,211,.2)] p-2">
      {staff.length === 0 && (
        <p className="d-muted p-2 text-sm">No employees yet.</p>
      )}

      {staff.map((e) => (
        <label
          key={e.id}
          className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 hover:bg-white/5"
        >
          <input
            type="checkbox"
            className="accent-[#ff4d9d]"
            checked={value.includes(e.id)}
            onChange={() => toggle(e.id)}
          />
          <Avatar
            name={e.name}
            size={26}
            imageUrl={e.profileImage?.url || ""}
          />
          <span className="text-sm">{e.name}</span>
          <span className="d-muted ml-auto text-xs">{e.role}</span>
        </label>
      ))}

      <p className="d-muted px-2 pt-1 text-xs">
        {value.length} selected. No limit on team size.
      </p>
    </div>
  );
}

/* ---------- manager: create project ---------- */
function CreateProjectModal({ staff, onClose, onCreate, notify }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("group");
  const [dueDate, setDueDate] = useState("");
  const [memberIds, setMemberIds] = useState([]);
  const [milestones, setMilestones] = useState([]);
  const [milestoneText, setMilestoneText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const changeType = (next) => {
    setType(next);
    if (next === "individual") setMemberIds((ids) => ids.slice(0, 1));
  };

  const addMilestone = () => {
    const text = milestoneText.trim();
    if (!text) return;
    setMilestones((list) => [...list, text]);
    setMilestoneText("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");

    if (name.trim().length < 3) {
      setError("Project name must contain at least 3 characters.");
      return;
    }

    setBusy(true);

    const result = await onCreate({
      name,
      description,
      type,
      dueDate,
      memberIds,
      milestones,
    });

    setBusy(false);

    if (!result.success) {
      setError(result.message);
      return;
    }

    notify("ok", "Project created. Members were notified.");
    onClose();
  };

  return (
    <Modal title="Create Project" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="d-label">Project name *</label>
          <input
            className="d-field"
            placeholder="e.g. Website Redesign"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label className="d-label">Description</label>
          <textarea
            className="d-field min-h-[80px]"
            placeholder="Optional details"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="d-label">Project type</label>
            <select
              className="d-field"
              value={type}
              onChange={(e) => changeType(e.target.value)}
            >
              <option value="group">Group (2 or more employees)</option>
              <option value="individual">Individual (1 employee)</option>
            </select>
          </div>

          <div>
            <label className="d-label">Due date</label>
            <input
              type="date"
              className="d-field"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="d-label">
            {type === "group" ? "Team members" : "Assign to"}
          </label>
          <MemberPicker
            staff={staff}
            type={type}
            value={memberIds}
            onChange={setMemberIds}
          />
        </div>

        <div>
          <label className="d-label">Milestones</label>

          <div className="flex gap-2">
            <input
              className="d-field"
              placeholder="e.g. Finish wireframes"
              value={milestoneText}
              onChange={(e) => setMilestoneText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addMilestone();
                }
              }}
            />
            <button type="button" className="d-btn-ghost" onClick={addMilestone}>
              <Plus size={15} /> Add
            </button>
          </div>

          {milestones.length > 0 && (
            <ul className="mt-2 space-y-1">
              {milestones.map((m, i) => (
                <li
                  key={`${m}-${i}`}
                  className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-1.5 text-sm"
                >
                  {m}
                  <button
                    type="button"
                    className="text-[#c9a5b6] hover:text-white"
                    onClick={() =>
                      setMilestones((list) => list.filter((_, x) => x !== i))
                    }
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {error && <p className="ml-2 text-sm text-[#ff9bb8]">{error}</p>}

        <div className="flex justify-end gap-3">
          <button type="button" className="d-btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="d-btn" disabled={busy}>
            {busy ? "Creating..." : "Create Project"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- manager: change members ---------- */
function EditMembersModal({ project, staff, onClose, onSave, notify }) {
  const [memberIds, setMemberIds] = useState(project.members.map((m) => m.id));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError("");
    setBusy(true);

    const result = await onSave(project.id, { memberIds });

    setBusy(false);

    if (!result.success) {
      setError(result.message);
      return;
    }

    notify("ok", "Team updated.");
    onClose();
  };

  return (
    <Modal title="Edit Team" onClose={onClose}>
      <div className="space-y-4">
        <MemberPicker
          staff={staff}
          type={project.type}
          value={memberIds}
          onChange={setMemberIds}
        />

        {error && <p className="ml-2 text-sm text-[#ff9bb8]">{error}</p>}

        <div className="flex justify-end gap-3">
          <button className="d-btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="d-btn" disabled={busy} onClick={save}>
            {busy ? "Saving..." : "Save Team"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- card in the list ---------- */
function ProjectCard({ project, onOpen }) {
  return (
    <button type="button" onClick={onOpen} className="d-card w-full text-left">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[0.95rem] font-semibold leading-snug">
          {project.name}
        </h3>
        <TypeTag type={project.type} />
      </div>

      <div className="mt-2">
        <StatusBadge status={project.status} />
      </div>

      {project.description && (
        <p className="d-muted mt-2 line-clamp-2 text-xs">
          {project.description}
        </p>
      )}

      <div className="mt-3">
        <div className="mb-1 flex justify-between text-xs">
          <span className="d-muted">Progress</span>
          <span>{project.progress}%</span>
        </div>
        <ProgressBar value={project.progress} />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {project.members.map((m) => (
          <MemberChip key={m.id} member={m} />
        ))}
      </div>

      <p className="d-muted mt-3 flex items-center gap-1 text-xs">
        <CalendarDays size={13} />
        {project.dueDate || "No date"}
      </p>
    </button>
  );
}

/* ---------- one project dashboard ---------- */
function ProjectDashboard({ project, staff, actions, onBack, notify }) {
  const { role, me } = useApp();

  const manager = role === "manager";
  const isMember = project.members.some((m) => m.id === me?.id);
  const completed = project.status === "completed";
  const canTick = (manager || isMember) && !completed;

  const [milestoneText, setMilestoneText] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState("");

  const run = async (key, job, okText) => {
    setBusy(key);
    const result = await job();
    setBusy("");

    if (!result.success) notify("err", result.message);
    else if (okText) notify("ok", okText);

    return result;
  };

  const addMilestone = async (e) => {
    e.preventDefault();
    const text = milestoneText.trim();
    if (!text) return;

    const result = await run("add", () => actions.addMilestone(project.id, text));
    if (result.success) setMilestoneText("");
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${project.name}"? This cannot be undone.`)) {
      return;
    }

    const result = await actions.deleteProject(project.id);

    if (!result.success) notify("err", result.message);
    else onBack();
  };

  return (
    <div className="space-y-5">
      <button className="d-btn-ghost !px-3 !py-1.5 text-sm" onClick={onBack}>
        <ArrowLeft size={15} /> All projects
      </button>

      <div className="d-panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="serif text-3xl font-semibold">{project.name}</h2>
              <TypeTag type={project.type} />
              <StatusBadge status={project.status} />
            </div>

            {project.description && (
              <p className="d-muted mt-2 max-w-2xl text-sm">
                {project.description}
              </p>
            )}

            <p className="d-muted mt-2 flex items-center gap-1 text-xs">
              <CalendarDays size={13} />
              {project.dueDate || "No due date"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {manager && (
              <>
                <select
                  className="d-field !w-auto !py-2 text-sm"
                  value={project.status}
                  onChange={(e) =>
                    run("status", () =>
                      actions.setStatus(project.id, e.target.value)
                    )
                  }
                >
                  {Object.entries(STATUS).map(([key, s]) => (
                    <option key={key} value={key}>
                      {s.label}
                    </option>
                  ))}
                </select>

                <button className="d-btn-ghost" onClick={() => setEditing(true)}>
                  <Pencil size={15} /> Team
                </button>

                <button
                  className="rounded-full p-2 text-[#c9a5b6] hover:bg-white/10 hover:text-[#fca5a5]"
                  title="Delete project"
                  onClick={remove}
                >
                  <Trash2 size={17} />
                </button>
              </>
            )}

            {!manager && isMember && !completed && (
              <>
                {(project.status === "planning" ||
                  project.status === "review") && (
                  <button
                    className="d-btn"
                    disabled={busy === "status"}
                    onClick={() =>
                      run("status", () =>
                        actions.setStatus(project.id, "inprogress")
                      )
                    }
                  >
                    {project.status === "review"
                      ? "Back to In Progress"
                      : "Start Project"}
                  </button>
                )}

                {project.status === "inprogress" && (
                  <button
                    className="d-btn"
                    disabled={busy === "status"}
                    onClick={() =>
                      run(
                        "status",
                        () => actions.setStatus(project.id, "review"),
                        "Sent to the manager for review."
                      )
                    }
                  >
                    <Send size={15} /> Submit for Review
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-1 flex justify-between text-sm">
            <span className="d-muted">Overall progress</span>
            <span className="font-semibold">{project.progress}%</span>
          </div>
          <ProgressBar value={project.progress} />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {/* milestones */}
          <div className="d-panel p-6">
            <h3 className="serif text-xl font-semibold">Milestones</h3>

            {project.milestones.length === 0 && (
              <p className="d-muted mt-3 text-sm">No milestones yet.</p>
            )}

            <ul className="mt-3 space-y-2">
              {project.milestones.map((m) => {
                const doneBy = project.members.find((x) => x.id === m.doneBy);

                return (
                  <li
                    key={m.id}
                    className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5"
                  >
                    <button
                      type="button"
                      disabled={!canTick}
                      onClick={() =>
                        run(`m-${m.id}`, () =>
                          actions.toggleMilestone(project.id, m.id)
                        )
                      }
                      className="shrink-0 disabled:opacity-50"
                      aria-label="Toggle milestone"
                    >
                      {m.done ? (
                        <CheckCircle2 size={20} color="#86efac" />
                      ) : (
                        <Circle size={20} color="#c9a5b6" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm ${
                          m.done ? "d-muted line-through" : ""
                        }`}
                      >
                        {m.text}
                      </p>
                      {m.done && doneBy && (
                        <p className="d-muted text-xs">
                          Done by {doneBy.name}
                        </p>
                      )}
                    </div>

                    {manager && (
                      <button
                        type="button"
                        className="text-[#c9a5b6] hover:text-[#fca5a5]"
                        title="Remove milestone"
                        onClick={() =>
                          run("rm", () =>
                            actions.removeMilestone(project.id, m.id)
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>

            {manager && (
              <form onSubmit={addMilestone} className="mt-4 flex gap-2">
                <input
                  className="d-field"
                  placeholder="Add a milestone"
                  value={milestoneText}
                  onChange={(e) => setMilestoneText(e.target.value)}
                />
                <button className="d-btn" disabled={busy === "add"}>
                  <Plus size={15} /> Add
                </button>
              </form>
            )}
          </div>

          {/* AI assistant (next step) */}
          <div className="d-panel flex items-center gap-3 p-5">
            <Sparkles size={20} color="#ff4d9d" />
            <div>
              <p className="text-sm font-semibold">AI Project Assistant</p>
              <p className="d-muted text-xs">
                Chatbot for this project is coming in the next step.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-5">
          {/* members */}
          <div className="d-panel p-6">
            <h3 className="serif text-xl font-semibold">
              Team ({project.members.length})
            </h3>

            <ul className="mt-3 space-y-2">
              {project.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar
                    name={m.name || "?"}
                    size={34}
                    imageUrl={m.profileImage?.url || ""}
                  />
                  <div>
                    <p className="text-sm font-medium">
                      {m.name}
                      {m.id === me?.id && (
                        <span className="d-muted"> (you)</span>
                      )}
                    </p>
                    <p className="d-muted text-xs">{m.role}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* activity */}
          <div className="d-panel p-6">
            <h3 className="serif text-xl font-semibold">Activity</h3>

            {project.activity.length === 0 && (
              <p className="d-muted mt-3 text-sm">No activity yet.</p>
            )}

            <ul className="mt-3 max-h-80 space-y-3 overflow-y-auto">
              {project.activity.map((a, i) => (
                <li key={`${a.at}-${i}`} className="text-sm">
                  <p className="leading-snug">{a.text}</p>
                  <p className="d-muted text-xs">{relTime(a.at)}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {editing && (
        <EditMembersModal
          project={project}
          staff={staff}
          notify={notify}
          onSave={actions.updateProject}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

/* ---------- page ---------- */
export default function ProjectsPage() {
  const { role, employees } = useApp();
  const manager = role === "manager";

  const actions = useProjects();
  const { projects, loading, error } = actions;

  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [flash, setFlash] = useState(null);

  const notify = (type, text) => setFlash({ type, text });

  useEffect(() => {
    if (!flash) return undefined;
    const id = setTimeout(() => setFlash(null), 5000);
    return () => clearTimeout(id);
  }, [flash]);

  const staff = useMemo(
    () => employees.filter((e) => e.accountRole !== "manager"),
    [employees]
  );

  const groups = projects.filter((p) => p.type === "group");
  const individual = projects.filter((p) => p.type !== "group");
  const current = projects.find((p) => p.id === openId);

  if (current) {
    return (
      <>
        {flash && (
          <div
            className={`mb-4 rounded-xl border p-3 text-sm ${
              flash.type === "ok"
                ? "border-green-500/30 bg-green-500/10 text-green-300"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {flash.text}
          </div>
        )}

        <ProjectDashboard
          project={current}
          staff={staff}
          actions={actions}
          notify={notify}
          onBack={() => setOpenId(null)}
        />
      </>
    );
  }

  const section = (title, list) =>
    list.length > 0 && (
      <div className="space-y-3">
        <h2 className="serif text-2xl font-semibold">{title}</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => (
            <ProjectCard key={p.id} project={p} onOpen={() => setOpenId(p.id)} />
          ))}
        </div>
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="d-muted text-sm">
          {manager
            ? "Create individual or group projects and follow the team's progress."
            : "Your groups and projects. Open one to see your team and update progress."}
        </p>

        {manager && (
          <button className="d-btn" onClick={() => setCreating(true)}>
            <Plus size={16} /> New Project
          </button>
        )}
      </div>

      {flash && (
        <div
          className={`rounded-xl border p-3 text-sm ${
            flash.type === "ok"
              ? "border-green-500/30 bg-green-500/10 text-green-300"
              : "border-red-500/30 bg-red-500/10 text-red-300"
          }`}
        >
          {flash.text}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading && <p className="d-muted text-sm">Loading projects...</p>}

      {!loading && projects.length === 0 && (
        <div className="d-panel p-10 text-center">
          <FolderKanban size={28} className="mx-auto" color="#ff4d9d" />
          <p className="serif mt-2 text-2xl font-semibold">No projects yet</p>
          <p className="d-muted mt-1 text-sm">
            {manager
              ? "Click New Project to create the first one."
              : "You are not part of any project right now."}
          </p>
        </div>
      )}

      {section(manager ? "Group projects" : "My Groups", groups)}
      {section(manager ? "Individual projects" : "My Projects", individual)}

      {creating && (
        <CreateProjectModal
          staff={staff}
          notify={notify}
          onCreate={actions.createProject}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
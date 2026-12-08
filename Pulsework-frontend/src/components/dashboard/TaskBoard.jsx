import { useEffect, useState } from "react";
import {
  LayoutGrid, List, Plus, Trash2, CalendarDays, Send, CheckCircle2,
  Play, RotateCcw, Hand, AlertTriangle, X,
} from "lucide-react";
import { useApp } from "./AppContext";
import { Avatar, PriorityBadge, Modal } from "./ui";
import CreateTaskModal from "./CreateTaskModal";
import { isOverdue, isActive, getAssigneeId } from "./data";

const COLS = [
  { key: "todo", label: "To-Do", match: ["todo"] },
  { key: "inprogress", label: "In Progress", match: ["inprogress", "revision_requested"] },
  { key: "pending_approval", label: "Pending Approval", match: ["pending_approval"] },
  { key: "done", label: "Done", match: ["done"] },
];

const STATUS_STYLE = {
  todo: { label: "To-Do", color: "#f3b7d3" },
  inprogress: { label: "In Progress", color: "#c4b5fd" },
  revision_requested: { label: "Correction Needed", color: "#fde68a" },
  pending_approval: { label: "Pending Approval", color: "#93c5fd" },
  done: { label: "Done", color: "#86efac" },
};

const passes = (task, selected) => {
  if (!selected || selected === "all") return true;
  if (selected === "overdue") return isOverdue(task);
  if (selected === "active") return isActive(task);
  if (selected === "inprogress") {
    return ["inprogress", "revision_requested"].includes(task.status);
  }
  return task.status === selected;
};

function StatusBadge({ status }) {
  const s = STATUS_STYLE[status] || STATUS_STYLE.todo;

  return (
    <span
      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ color: s.color, border: `1px solid ${s.color}66`, background: `${s.color}1f` }}
    >
      {s.label}
    </span>
  );
}

/* ---------- manager: ask for a correction ---------- */
function CorrectionModal({ task, onClose, notify }) {
  const { requestCorrection } = useApp();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);

    const result = await requestCorrection(task.id, message);

    setBusy(false);

    if (!result.success) {
      setError(result.message);
      return;
    }

    notify("ok", result.message);
    onClose();
  };

  return (
    <Modal title="Request Correction" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="d-muted text-sm">
          Tell the employee what to change in{" "}
          <span className="font-semibold text-white">{task.title}</span>.
        </p>
        <div>
          <label className="d-label">Correction message *</label>
          <textarea
            className="d-field min-h-[110px]"
            placeholder="e.g. Please fix the mobile layout and resubmit"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>
        {error && <p className="ml-2 text-sm text-[#ff9bb8]">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" className="d-btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="d-btn" disabled={busy}>
            {busy ? "Sending..." : "Send Correction"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- buttons that depend on role + status ---------- */
function TaskActions({ task, notify, onCorrection }) {
  const { role, me, moveTask, submitTask, approveTask, claimTask } = useApp();
  const [busy, setBusy] = useState("");

  const manager = role === "manager";
  const assignee = getAssigneeId(task);
  const mine = role === "employee" && assignee === me?.id;
  const isOpen = !assignee;

  const run = async (key, job) => {
    setBusy(key);
    const result = await job();
    setBusy("");
    if (result?.message) notify(result.success ? "ok" : "err", result.message);
  };

  const small = "d-btn !px-3 !py-1.5 text-xs";
  const ghost = "d-btn-ghost !px-3 !py-1.5 text-xs";

  if (task.status === "done") {
    return (
      <p className="flex items-center gap-1.5 text-xs text-[#86efac]">
        <CheckCircle2 size={14} /> Approved and completed
      </p>
    );
  }

  if (!manager && isOpen && task.status === "todo") {
    return (
      <button className={small} disabled={busy === "claim"} onClick={() => run("claim", () => claimTask(task.id))}>
        <Hand size={14} /> {busy === "claim" ? "Taking..." : "Take Task"}
      </button>
    );
  }

  if (mine) {
    if (task.status === "todo") {
      return (
        <button className={small} disabled={busy === "start"} onClick={() => run("start", () => moveTask(task.id, "inprogress"))}>
          <Play size={14} /> {busy === "start" ? "Starting..." : "Start Task"}
        </button>
      );
    }

    if (task.status === "inprogress" || task.status === "revision_requested") {
      return (
        <button className={small} disabled={busy === "submit"} onClick={() => run("submit", () => submitTask(task.id))}>
          <Send size={14} />
          {busy === "submit"
            ? "Submitting..."
            : task.status === "revision_requested"
            ? "Submit Correction"
            : "Submit for Approval"}
        </button>
      );
    }

    if (task.status === "pending_approval") {
      return <p className="d-muted text-xs">Submitted. Waiting for manager approval.</p>;
    }
  }

  if (manager) {
    if (task.status === "todo") {
      return (
        <button className={ghost} disabled={busy === "start"} onClick={() => run("start", () => moveTask(task.id, "inprogress"))}>
          <Play size={14} /> Move to In Progress
        </button>
      );
    }

    if (task.status === "inprogress") {
      return (
        <button className={ghost} disabled={busy === "back"} onClick={() => run("back", () => moveTask(task.id, "todo"))}>
          <RotateCcw size={14} /> Back to To-Do
        </button>
      );
    }

    if (task.status === "pending_approval") {
      return (
        <div className="flex flex-wrap gap-2">
          <button className={small} disabled={busy === "approve"} onClick={() => run("approve", () => approveTask(task.id))}>
            <CheckCircle2 size={14} /> {busy === "approve" ? "Approving..." : "Approve"}
          </button>
          <button className={ghost} onClick={() => onCorrection(task)}>
            <AlertTriangle size={14} /> Request Correction
          </button>
        </div>
      );
    }

    if (task.status === "revision_requested") {
      return <p className="text-xs text-[#fde68a]">Waiting for the employee to correct it.</p>;
    }
  }

  return null;
}

function TaskCard({ task, notify, onCorrection }) {
  const { employees, role, canEdit, deleteTask, toggleSubtask } = useApp();
  const owner = employees.find((e) => e.id === getAssigneeId(task));
  const overdue = isOverdue(task);
  const editable = canEdit(task);
  const draggable = editable && ["todo", "inprogress"].includes(task.status);

  const remove = async () => {
    const result = await deleteTask(task.id);
    if (result && !result.success) notify("err", result.message);
  };

  return (
    <div
      className="d-card"
      draggable={draggable}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", task.id)}
      style={{ cursor: draggable ? "grab" : "default" }}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[0.95rem] font-semibold leading-snug">{task.title}</h3>
        <PriorityBadge priority={task.priority} />
      </div>

      <div className="mt-2">
        <StatusBadge status={task.status} />
      </div>

      {task.description && <p className="d-muted mt-2 text-xs">{task.description}</p>}

      {task.status === "revision_requested" && task.correctionMessage && (
        <div className="mt-3 rounded-xl border border-[#fbbf24]/50 bg-[#fbbf24]/10 p-2.5 text-xs text-[#fde68a]">
          <p className="font-semibold">Manager's correction</p>
          <p className="mt-0.5 leading-snug">{task.correctionMessage}</p>
        </div>
      )}

      {task.tags?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {task.tags.map((t) => <span key={t} className="d-tag">{t}</span>)}
        </div>
      )}

      {task.subtasks?.length > 0 && (
        <ul className="mt-3 space-y-1">
          {task.subtasks.map((s) => (
            <li key={s.id} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={!!s.done}
                disabled={!editable}
                onChange={() => toggleSubtask(task.id, s.id)}
                className="accent-[#ff4d9d]"
              />
              <span className={s.done ? "d-muted line-through" : ""}>{s.text}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex items-center justify-between text-xs">
        <span className={`flex items-center gap-1 ${overdue ? "font-semibold text-[#fca5a5]" : "d-muted"}`}>
          <CalendarDays size={13} />
          {task.dueDate || "No date"}
          {overdue && " (overdue)"}
        </span>
        <span className="flex items-center gap-1.5">
          {owner && <Avatar name={owner.name} size={22} imageUrl={owner.profileImage?.url || ""} />}
          <span className="d-muted">{owner ? owner.name : "Open task"}</span>
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[rgba(243,183,211,.12)] pt-3">
        <TaskActions task={task} notify={notify} onCorrection={onCorrection} />

        {role === "manager" && (
          <button
            className="shrink-0 rounded-full p-1.5 text-[#c9a5b6] hover:bg-white/10 hover:text-[#fca5a5]"
            onClick={remove}
            title="Delete task"
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

export default function TaskBoard({ selectedStatus = "all", onShowAll, onNavigate }) {
  const { role, employees, tasks, moveTask } = useApp();
  const manager = role === "manager";

  const [mode, setMode] = useState("kanban");
  const [creating, setCreating] = useState(false);
  const [over, setOver] = useState(null);
  const [flash, setFlash] = useState(null);
  const [correctionTask, setCorrectionTask] = useState(null);

  const notify = (type, text) => setFlash({ type, text });

  useEffect(() => {
    if (!flash) return undefined;
    const id = setTimeout(() => setFlash(null), 5000);
    return () => clearTimeout(id);
  }, [flash]);

  const visible = tasks.filter((t) => passes(t, selectedStatus));

  const handleDrop = async (e, column) => {
    e.preventDefault();
    setOver(null);

    const id = e.dataTransfer.getData("text/plain");
    if (!id) return;

    if (!["todo", "inprogress"].includes(column)) {
      notify("err", "Use Submit for Approval and Approve to complete a task.");
      return;
    }

    const result = await moveTask(id, column);
    if (result && !result.success && result.message) notify("err", result.message);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="d-muted text-sm">
          {manager
            ? "Approve submitted work or send a correction. Tasks finish only after your approval."
            : "Start a task, then submit it for approval. It is Done only after the manager approves."}
        </p>

        <div className="flex items-center gap-2">
          <div className="flex overflow-hidden rounded-full border border-[#d98aab]">
            <button
              onClick={() => setMode("kanban")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-sm ${mode === "kanban" ? "bg-[#b8386d] text-white" : "text-[#f3b7d3]"}`}
            >
              <LayoutGrid size={15} /> Board
            </button>
            <button
              onClick={() => setMode("list")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-sm ${mode === "list" ? "bg-[#b8386d] text-white" : "text-[#f3b7d3]"}`}
            >
              <List size={15} /> List
            </button>
          </div>

          {manager && (
            <button className="d-btn" onClick={() => setCreating(true)}>
              <Plus size={16} /> Quick Create
            </button>
          )}
        </div>
      </div>

      {selectedStatus !== "all" && (
        <div className="flex items-center gap-2">
          <span className="d-tag">Filter: {selectedStatus}</span>
          {onShowAll && (
            <button className="d-btn-ghost !px-3 !py-1 text-xs" onClick={onShowAll}>
              <X size={13} /> Show all
            </button>
          )}
        </div>
      )}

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

      {manager && employees.filter((e) => e.accountRole !== "manager").length === 0 && (
        <div className="d-panel flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm">Add an employee to assign tasks, or create an open task for the whole team.</p>
          {onNavigate && (
            <button className="d-btn-ghost" onClick={() => onNavigate("team")}>Add Employee</button>
          )}
        </div>
      )}

      {visible.length === 0 && (
        <div className="d-panel p-10 text-center">
          <p className="serif text-2xl font-semibold">No tasks here yet</p>
          <p className="d-muted mt-1 text-sm">
            {manager ? "Click Quick Create to add the first task." : "Nothing is assigned to you right now."}
          </p>
        </div>
      )}

      {visible.length > 0 && mode === "kanban" && (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
          {COLS.map((col) => {
            const items = visible.filter((t) => col.match.includes(t.status));

            return (
              <div
                key={col.key}
                className={`d-col ${over === col.key ? "over" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setOver(col.key); }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => handleDrop(e, col.key)}
              >
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="serif text-xl font-semibold">{col.label}</h2>
                  <span className="d-tag">{items.length}</span>
                </div>

                <div className="space-y-3">
                  {items.map((t) => (
                    <TaskCard key={t.id} task={t} notify={notify} onCorrection={setCorrectionTask} />
                  ))}
                  {items.length === 0 && (
                    <p className="d-muted py-8 text-center text-sm">No tasks</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {visible.length > 0 && mode === "list" && (
        <div className="d-panel overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="d-muted text-xs uppercase tracking-widest">
              <tr>
                <th className="p-4">Task</th>
                <th className="p-4">Assignee</th>
                <th className="p-4">Priority</th>
                <th className="p-4">Due</th>
                <th className="p-4">Status</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((t) => {
                const owner = employees.find((e) => e.id === getAssigneeId(t));

                return (
                  <tr key={t.id} className="border-t border-[rgba(243,183,211,.1)] align-top">
                    <td className="p-4 font-medium">{t.title}</td>
                    <td className="p-4">{owner ? owner.name : <span className="d-muted">Open task</span>}</td>
                    <td className="p-4"><PriorityBadge priority={t.priority} /></td>
                    <td className={`p-4 ${isOverdue(t) ? "font-semibold text-[#fca5a5]" : ""}`}>{t.dueDate || "-"}</td>
                    <td className="p-4"><StatusBadge status={t.status} /></td>
                    <td className="p-4">
                      <TaskActions task={t} notify={notify} onCorrection={setCorrectionTask} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {creating && <CreateTaskModal onClose={() => setCreating(false)} />}
      {correctionTask && (
        <CorrectionModal task={correctionTask} notify={notify} onClose={() => setCorrectionTask(null)} />
      )}
    </div>
  );
}
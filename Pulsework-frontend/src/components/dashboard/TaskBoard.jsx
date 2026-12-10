import { useState } from "react";
import { LayoutGrid, List, Plus, Trash2, ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { useApp } from "./AppContext";
import { Avatar, PriorityBadge } from "./ui";
import CreateTaskModal from "./CreateTaskModal";
import { isOverdue, STATUS_LABEL } from "./data";

const COLS = [
  { key: "todo", label: "To-Do" },
  { key: "inprogress", label: "In Progress" },
  { key: "done", label: "Done" },
];

function TaskCard({ task }) {
  const { employees, moveTask, deleteTask, toggleSubtask, canEdit, role } = useApp();
  const owner = employees.find((e) => e.id === task.assignedTo);
  const editable = canEdit(task);
  const idx = COLS.findIndex((c) => c.key === task.status);
  const overdue = isOverdue(task);

  return (
    <div
      className="d-card"
      draggable={editable}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", task.id)}
      style={{ cursor: editable ? "grab" : "default" }}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[0.95rem] font-semibold leading-snug">{task.title}</h3>
        <PriorityBadge priority={task.priority} />
      </div>

      {task.description && <p className="d-muted mt-1 text-xs">{task.description}</p>}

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
                checked={s.done}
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
          {owner ? <Avatar name={owner.name} size={22} /> : (
            <span className="grid h-[22px] w-[22px] place-items-center rounded-full border border-dashed border-[#d98aab] text-[10px]">?</span>
          )}
          <span className="d-muted">{owner ? owner.name : "Unassigned"}</span>
        </span>
      </div>

      {editable && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[rgba(243,183,211,.12)] pt-3">
          <div className="flex gap-1.5">
            <button
              className="d-btn-ghost !px-2 !py-1 text-xs"
              disabled={idx === 0}
              onClick={() => moveTask(task.id, COLS[idx - 1].key)}
              title="Move back"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              className="d-btn-ghost !px-3 !py-1 text-xs"
              disabled={idx === COLS.length - 1}
              onClick={() => moveTask(task.id, COLS[idx + 1].key)}
            >
              {idx < COLS.length - 1 ? `Move to ${COLS[idx + 1].label}` : "Completed"} <ChevronRight size={14} />
            </button>
          </div>
          {role === "manager" && (
            <button
              className="rounded-full p-1.5 text-[#c9a5b6] hover:bg-white/10 hover:text-[#fca5a5]"
              onClick={() => deleteTask(task.id)}
              title="Delete task"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function TaskBoard() {
  const { role, employees, visibleTasks, moveTask, canEdit } = useApp();
  const [mode, setMode] = useState("kanban");
  const [creating, setCreating] = useState(false);
  const [over, setOver] = useState(null);

  const handleDrop = (e, status) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    const t = visibleTasks.find((x) => x.id === id);
    if (t && canEdit(t)) moveTask(id, status);
    setOver(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="d-muted text-sm">
          {role === "manager"
            ? "Drag cards between columns or use the move buttons."
            : "Showing only tasks assigned to you. Mark them complete when done."}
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

          {role === "manager" && (
            <button className="d-btn" onClick={() => setCreating(true)}>
              <Plus size={16} /> Quick Create
            </button>
          )}
        </div>
      </div>

      {visibleTasks.length === 0 && (
        <div className="d-panel p-10 text-center">
          <p className="serif text-2xl font-semibold">No tasks here yet</p>
          <p className="d-muted mt-1 text-sm">
            {role === "manager" ? "Click Quick Create to add the first task." : "Nothing is assigned to you right now."}
          </p>
        </div>
      )}

      {visibleTasks.length > 0 && mode === "kanban" && (
        <div className="grid gap-4 lg:grid-cols-3">
          {COLS.map((col) => {
            const items = visibleTasks.filter((t) => t.status === col.key);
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
                  {items.map((t) => <TaskCard key={t.id} task={t} />)}
                  {items.length === 0 && (
                    <p className="d-muted py-8 text-center text-sm">Drop a task here</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {visibleTasks.length > 0 && mode === "list" && (
        <div className="d-panel overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="d-muted text-xs uppercase tracking-widest">
              <tr>
                <th className="p-4">Task</th>
                <th className="p-4">Assignee</th>
                <th className="p-4">Priority</th>
                <th className="p-4">Due</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody>
              {visibleTasks.map((t) => {
                const owner = employees.find((e) => e.id === t.assignedTo);
                return (
                  <tr key={t.id} className="border-t border-[rgba(243,183,211,.1)]">
                    <td className="p-4 font-medium">{t.title}</td>
                    <td className="p-4">{owner ? owner.name : <span className="d-muted">Unassigned</span>}</td>
                    <td className="p-4"><PriorityBadge priority={t.priority} /></td>
                    <td className={`p-4 ${isOverdue(t) ? "font-semibold text-[#fca5a5]" : ""}`}>{t.dueDate || "-"}</td>
                    <td className="p-4">
                      <select
                        className="d-field !w-auto"
                        value={t.status}
                        disabled={!canEdit(t)}
                        onChange={(e) => moveTask(t.id, e.target.value)}
                      >
                        {Object.entries(STATUS_LABEL).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {creating && <CreateTaskModal onClose={() => setCreating(false)} />}
    </div>
  );
}
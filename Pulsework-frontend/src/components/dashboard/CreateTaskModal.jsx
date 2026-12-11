import { useState } from "react";
import { X, AlertTriangle } from "lucide-react";
import { useApp } from "./AppContext";
import { Modal, AiButton, TypingText } from "./ui";
import { aiAssign, generateSubtasks, activeCount, futureDate, uid } from "./data";

export default function CreateTaskModal({ onClose }) {
  const { employees, tasks, addTask } = useApp();
  const assignableEmployees = employees.filter(
    (e) => e.accountRole !== "manager"
  );
  const [form, setForm] = useState({
    title: "", description: "", priority: "Medium", dueDate: futureDate(3), tags: "", assignedTo: "",
  });
  const [subtasks, setSubtasks] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState("");
  const [aiMsg, setAiMsg] = useState("");

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const tagList = form.tags.split(",").map((t) => t.trim()).filter(Boolean);
  const selActive = form.assignedTo ? activeCount(tasks, form.assignedTo) : 0;
  const selName = assignableEmployees.find((e) => e.id === form.assignedTo)?.name;

  const runAi = (kind) => {
    if (form.title.trim().length < 3) {
      setAiMsg("Type a task title first so AI can read the keywords.");
      return;
    }
    if (kind === "assign" && assignableEmployees.length === 0) {
      setAiMsg("Add an employee first, then AI can assign tasks.");
      return;
    }
    setAiBusy(kind);
    setAiMsg("");
    setTimeout(() => {
      if (kind === "assign") {
        const r = aiAssign({ title: form.title, tags: tagList }, assignableEmployees, tasks);
        if (r) {
          setForm((f) => ({ ...f, assignedTo: r.employee.id }));
          setAiMsg(r.message);
          setError("");
        }
      } else {
        setSubtasks(generateSubtasks(form.title).map((text) => ({ id: uid(), text, done: false })));
        setAiMsg("✨ AI generated subtasks. Edit or remove any before saving.");
      }
      setAiBusy("");
    }, 800);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError("");
    setSaving(true);
    try {
      const result = await addTask({
        title: form.title,
        description: form.description.trim(),
        priority: form.priority,
        dueDate: form.dueDate,
        tags: tagList,
        assignedTo: form.assignedTo,
        subtasks,
      });
      if (!result?.success) {
        setError(result?.message || "Unable to create task.");
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Quick Create Task" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="d-label">Task Title</label>
          <input className="d-field" placeholder="e.g. Design login screen in Figma" value={form.title} onChange={set("title")} />
        </div>

        <div>
          <label className="d-label">Description</label>
          <textarea className="d-field min-h-[80px]" placeholder="Optional details" value={form.description} onChange={set("description")} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="d-label">Priority</label>
            <select className="d-field" value={form.priority} onChange={set("priority")}>
              <option>Low</option><option>Medium</option><option>High</option>
            </select>
          </div>
          <div>
            <label className="d-label">Due Date</label>
            <input type="date" className="d-field" value={form.dueDate} onChange={set("dueDate")} />
          </div>
        </div>

        <div>
          <label className="d-label">Tags (comma separated)</label>
          <input className="d-field" placeholder="design, figma" value={form.tags} onChange={set("tags")} />
        </div>

        <div>
          <label className="d-label">Assign To</label>
          <div className="flex flex-wrap gap-2">
            <select className="d-field min-w-0 flex-1" value={form.assignedTo} onChange={set("assignedTo")}>
              <option value="">Select employee</option>
              {assignableEmployees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({activeCount(tasks, e.id)} active)
                </option>
              ))}
            </select>
            <AiButton loading={aiBusy === "assign"} onClick={() => runAi("assign")}>
              Auto-Assign with AI
            </AiButton>
          </div>
          {selActive >= 4 && (
            <p className="mt-2 flex items-center gap-2 text-sm text-[#fde68a]">
              <AlertTriangle size={15} /> {selName} already has {selActive} active tasks. Adding this will overload them.
            </p>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="d-label !mb-0">Subtasks</label>
            <AiButton loading={aiBusy === "subtasks"} onClick={() => runAi("subtasks")}>
              Generate Subtasks
            </AiButton>
          </div>
          {subtasks.length === 0 ? (
            <p className="d-muted text-sm">No subtasks yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {subtasks.map((s) => (
                <li key={s.id} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-1.5 text-sm">
                  {s.text}
                  <button
                    type="button"
                    onClick={() => setSubtasks((p) => p.filter((x) => x.id !== s.id))}
                    className="text-[#c9a5b6] hover:text-white"
                    aria-label="Remove subtask"
                  >
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {aiMsg && (
          <div className="d-ai-box text-sm">
            <TypingText key={aiMsg} text={aiMsg} speed={14} />
          </div>
        )}

        {error && <p className="ml-2 text-sm text-[#ff9bb8]">{error}</p>}

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" className="d-btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="d-btn" disabled={saving}>
            {saving ? "Creating..." : "Create Task"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
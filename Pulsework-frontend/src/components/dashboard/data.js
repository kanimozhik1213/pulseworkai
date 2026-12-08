export const MAX_TASKS = 5;

export const uid = () => Math.random().toString(36).slice(2, 10);

const iso = (n = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
export const futureDate = iso;
export const today = () => iso(0);

export const STATUS_LABEL = {
  todo: "To-Do",
  inprogress: "In Progress",
  pending_approval: "Pending Approval",
  revision_requested: "Correction Requested",
  done: "Done",
};

/* ---------- helpers ---------- */
export const getAssigneeId = (t) => t.assignedTo ?? t.assigneeId ?? null;
export const isActive = (t) => t.status !== "done";
export const isOverdue = (t) => isActive(t) && !!t.dueDate && t.dueDate < today();
export const activeCount = (tasks = [], empId) =>
  tasks.filter((t) => getAssigneeId(t) === empId && isActive(t)).length;
export const workloadPct = (n) => Math.min(100, Math.round((n / MAX_TASKS) * 100));

// more than 4 active tasks = overloaded
export const capacityState = (n) =>
  n > 4
    ? { key: "over", label: "Overloaded", color: "#ef4444" }
    : n >= 3
    ? { key: "busy", label: "Busy", color: "#eab308" }
    : { key: "free", label: "Available", color: "#22c55e" };

export const relTime = (isoTime) => {
  if (!isoTime) return "";
  const m = Math.floor((Date.now() - new Date(isoTime).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.floor(m / 60)}h ago`;
  return `${Math.floor(m / 1440)}d ago`;
};

/* ---------- AI (rule-based, no API key) ---------- */
const KEYWORDS = {
  design: ["ui/ux", "figma"], figma: ["figma", "ui/ux"], ui: ["ui/ux"], ux: ["ui/ux"],
  wireframe: ["figma", "ui/ux"], prototype: ["figma"],
  react: ["react"], frontend: ["react", "tailwind"], tailwind: ["tailwind"],
  javascript: ["javascript"], component: ["react"],
  api: ["api", "node.js"], backend: ["node.js", "mongodb"], server: ["node.js"],
  node: ["node.js"], database: ["mongodb"], mongodb: ["mongodb"], schema: ["mongodb"],
  python: ["python"], model: ["ml", "python"], ml: ["ml"], data: ["python", "pandas"],
  dataset: ["pandas"], pandas: ["pandas"],
  test: ["testing", "cypress"], testing: ["testing"], cypress: ["cypress"],
  bug: ["testing"], qa: ["testing"],
};

export function aiAssign({ title = "", tags = [] }, employees = [], tasks = []) {
  if (!employees.length) return null;
  const text = `${title} ${tags.join(" ")}`.toLowerCase();
  const wanted = new Set();
  text.split(/[^a-z0-9]+/).forEach((w) => (KEYWORDS[w] || []).forEach((s) => wanted.add(s)));
  employees.forEach((e) =>
    (e.skills || []).forEach((s) => {
      if (text.includes(s.toLowerCase())) wanted.add(s.toLowerCase());
    })
  );

  const minActive = Math.min(...employees.map((e) => activeCount(tasks, e.id)));
  const ranked = employees
    .map((e) => {
      const active = activeCount(tasks, e.id);
      const matched = (e.skills || []).filter((s) => wanted.has(s.toLowerCase()));
      return { e, active, matched, score: matched.length * 10 - active * 3 - (active > 4 ? 20 : 0) };
    })
    .sort((a, b) => b.score - a.score || a.active - b.active);

  const best = ranked[0];
  const pct = workloadPct(best.active);
  const skillPart = best.matched.length
    ? `Matches ${best.matched.map((s) => `'${s}'`).join(", ")} skill${best.matched.length > 1 ? "s" : ""}`
    : "No direct skill match";
  const loadPart = best.active === minActive ? `lowest workload at ${pct}%` : `workload at ${pct}%`;

  return {
    employee: best.e,
    message: `✨ AI Recommendation: Assigned to ${best.e.name} (${skillPart} & ${loadPart})`,
  };
}

export function generateSubtasks(title = "") {
  const t = title.toLowerCase();
  if (/\b(design|figma|ui|ux|wireframe)\b/.test(t))
    return ["Collect references and requirements", "Sketch wireframes", "Build hi-fi mockups", "Collect feedback and finalize"];
  if (/\b(api|backend|server|database|mongodb|schema)\b/.test(t))
    return ["Define endpoints and schema", "Implement controllers and validation", "Write API tests", "Document and review"];
  if (/\b(test|testing|bug|qa|fix)\b/.test(t))
    return ["Reproduce the issue", "Find the root cause", "Implement fix or write test cases", "Verify on all devices"];
  if (/\b(python|model|data|ml|dataset)\b/.test(t))
    return ["Collect and clean data", "Build baseline model", "Evaluate results", "Summarize findings"];
  return ["Understand requirements", "Break down and estimate", "Implement", "Review and test"];
}

export function buildInsight(employees = [], tasks = []) {
  if (!employees.length)
    return { headline: "Add your first employee to start assigning tasks.", points: [] };

  const active = tasks.filter(isActive);
  const overdue = tasks.filter(isOverdue);
  const loads = employees
    .map((e) => ({ e, n: activeCount(tasks, e.id) }))
    .sort((a, b) => b.n - a.n);
  const busiest = loads[0];
  const freest = loads[loads.length - 1];
  const unassigned = active.filter((t) => !getAssigneeId(t));
  const urgent = active.filter((t) => t.priority === "High" && t.status === "todo");

  let headline = "Team is on track. No bottlenecks detected.";
  if (busiest && busiest.n > 4)
    headline = `${busiest.e.name} is overloaded with ${busiest.n} active tasks. Rebalance work to avoid delays.`;
  else if (overdue.length)
    headline = `${overdue.length} overdue task${overdue.length > 1 ? "s" : ""} detected. "${overdue[0].title}" is the biggest bottleneck right now.`;
  else if (!tasks.length)
    headline = "No tasks yet. Create the first task and assign it to your team.";

  const points = [];
  if (overdue.length) points.push(`Overdue: ${overdue.slice(0, 2).map((t) => t.title).join(", ")}`);
  if (busiest && busiest.n > 0) points.push(`Busiest: ${busiest.e.name} (${workloadPct(busiest.n)}% workload)`);
  if (freest && busiest && freest.e.id !== busiest.e.id)
    points.push(`Free capacity: ${freest.e.name} (${workloadPct(freest.n)}%). Best pick for new tasks`);
  if (unassigned.length) points.push(`${unassigned.length} unassigned task${unassigned.length > 1 ? "s" : ""}`);
  if (urgent.length) points.push(`${urgent.length} high-priority task${urgent.length > 1 ? "s" : ""} still in To-Do`);
  return { headline, points };
}
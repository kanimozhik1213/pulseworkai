
import { useEffect, useState } from "react";

import {
  Sparkles,
  RefreshCw,
  UserPlus,
  ChevronLeft,
  ChevronRight,
  Users,
  CalendarDays,
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from "recharts";

import { useApp } from "./AppContext";

import {
  TypingText,
  Avatar,
  Modal,
  CapacityMeter,
  PriorityBadge,
} from "./ui";

import {
  activeCount,
  workloadPct,
  capacityState,
  isActive,
  isOverdue,
  buildInsight,
  relTime,
  getAssigneeId,
  STATUS_LABEL,
} from "./data";

/* =====================================================
   IMAGE LOADER
   Searches all folders inside src
===================================================== */

const imgs = import.meta.glob(
  "/src/**/*.{png,jpg,jpeg,webp,svg}",
  {
    eager: true,
    import: "default",
  }
);

const normalizePath = (path) =>
  path.toLowerCase().replace(/[^a-z0-9]/g, "");

const pick = (...words) => {
  const files = Object.entries(imgs);

  for (const word of words) {
    const search = normalizePath(word);

    const match = files.find(([path]) =>
      normalizePath(path).includes(search)
    );

    if (match) return match[1];
  }

  return null;
};

const IMG = {
  active: pick("task_blocks", "taskblocks"),
  workload: pick("multitasking"),
  overdue: pick("overdue"),
  done: pick("success"),
  todo: pick("todo_list", "todolist", "todo"),
  progress: pick("staircase", "progress"),
  finished: pick(
    "pencil_checklist",
    "pencilchecklist",
    "finished"
  ),
};

/* =====================================================
   PERSONAL INSIGHT
===================================================== */

function personalInsight(tasks, name) {
  const active = tasks.filter(isActive);
  const overdue = tasks.filter(isOverdue);

  const rank = {
    High: 0,
    Medium: 1,
    Low: 2,
  };

  const next = [...active].sort(
    (a, b) =>
      rank[a.priority] - rank[b.priority] ||
      (a.dueDate || "").localeCompare(b.dueDate || "")
  )[0];

  let headline = `No tasks assigned to you yet, ${name}.`;

  if (overdue.length) {
    headline = `${name}, you have ${overdue.length} overdue task${
      overdue.length > 1 ? "s" : ""
    }. Start with "${overdue[0].title}".`;
  } else if (next) {
    headline = `${name}, you have ${active.length} active task${
      active.length > 1 ? "s" : ""
    }. Next up: "${next.title}".`;
  } else if (tasks.length) {
    headline = `All caught up, ${name}. Great work!`;
  }

  return {
    headline,
    points: [
      `${tasks.filter((t) => !isActive(t)).length} completed so far`,
    ],
  };
}

/* =====================================================
   KPI CARD
===================================================== */

function Kpi({ image, label, value, hint, color }) {
  return (
    <div className="d-panel relative min-h-[150px] overflow-hidden p-5">
      {image && (
        <img
          src={image}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 h-full w-auto max-w-none opacity-90"
          style={{
            WebkitMaskImage:
              "linear-gradient(270deg,#000 45%,transparent 100%)",
            maskImage:
              "linear-gradient(270deg,#000 45%,transparent 100%)",
          }}
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      )}

      <div className="relative z-10">
        <span className="text-sm font-medium" style={{ color }}>
          {label}
        </span>

        <p className="serif mt-2 text-5xl font-semibold">
          {value}
        </p>

        <p className="d-muted mt-1 text-xs">
          {hint}
        </p>
      </div>
    </div>
  );
}

/* =====================================================
   LATEST ACTIVITY
===================================================== */

function LatestActivity({ latest }) {
  return (
    <div className="mt-4 rounded-xl border border-[rgba(243,183,211,.14)] bg-[rgba(34,13,28,.6)] px-4 py-3">
      <p className="text-[0.7rem] uppercase tracking-[0.2em] text-[#d98aab]">
        Latest activity
      </p>

      {latest ? (
        <>
          <p className="mt-1 text-sm leading-snug">
            {latest.text}
          </p>

          <p className="d-muted mt-0.5 text-xs">
            {relTime(latest.time)}
          </p>
        </>
      ) : (
        <p className="d-muted mt-1 text-sm">
          No activity yet.
        </p>
      )}
    </div>
  );
}

/* =====================================================
   CAROUSEL DOTS
===================================================== */

function Dots({ count, index, onPick, label }) {
  if (count < 2) return null;

  return (
    <div className="mt-3 flex items-center justify-center gap-1.5">
      {Array.from({ length: count }).map((_, i) => (
        <button
          key={i}
          type="button"
          onClick={() => onPick(i)}
          aria-label={`${label} ${i + 1}`}
          className={`h-2 rounded-full transition-all ${
            i === index
              ? "w-6 bg-[#ff4d9d]"
              : "w-2 bg-white/25 hover:bg-white/50"
          }`}
        />
      ))}
    </div>
  );
}

/* =====================================================
   CAROUSEL ARROWS
===================================================== */

function Arrow({ side, onClick, label }) {
  const Icon =
    side === "left" ? ChevronLeft : ChevronRight;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`absolute ${
        side === "left" ? "left-2" : "right-2"
      } top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white backdrop-blur hover:bg-[#b8386d]`}
    >
      <Icon size={18} />
    </button>
  );
}

/* =====================================================
   MANAGER EMPLOYEE CAROUSEL
===================================================== */

function EmployeeCarousel({
  employees,
  onOpen,
  onAdd,
  latest,
}) {
  const pages = [];

  for (let i = 0; i < employees.length; i += 2) {
    pages.push(employees.slice(i, i + 2));
  }

  const n = pages.length;

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const visibleIndex = n > 0 ? index % n : 0;

  useEffect(() => {
    const reduce = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (n < 2 || paused || reduce) {
      return undefined;
    }

    const id = setInterval(() => {
      setIndex((v) => (v + 1) % n);
    }, 3500);

    return () => clearInterval(id);
  }, [n, paused]);

  if (employees.length === 0) {
    return (
      <div>
        <div className="grid h-64 place-items-center rounded-2xl border border-dashed border-[rgba(243,183,211,.25)] p-6 text-center">
          <div>
            <Users
              size={36}
              className="mx-auto mb-3 text-[#d98aab]"
            />

            <p className="serif text-xl font-semibold">
              No employees yet
            </p>

            <p className="d-muted mt-1 text-sm">
              Add an employee and they will appear here.
            </p>

            <button
              className="d-btn mt-4"
              onClick={onAdd}
            >
              <UserPlus size={16} /> Add Employee
            </button>
          </div>
        </div>

        <LatestActivity latest={latest} />
      </div>
    );
  }

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="relative overflow-hidden rounded-2xl border border-[rgba(243,183,211,.16)] bg-[rgba(18,6,15,.5)]">
        <div
          className="flex transition-transform duration-700 ease-out"
          style={{
            transform: `translateX(-${visibleIndex * 100}%)`,
          }}
        >
          {pages.map((page, p) => (
            <div
              key={p}
              className="grid h-64 min-w-full grid-cols-2 gap-3 p-3 px-12"
            >
              {page.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onOpen(e.id)}
                  className="flex min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border border-[rgba(243,183,211,.16)] bg-[rgba(34,13,28,.85)] p-3 text-center transition hover:-translate-y-0.5 hover:border-[#ff4d9d]"
                  title={`Open ${e.name}`}
                >
                  <Avatar name={e.name} size={58} />

                  <span className="serif w-full truncate text-xl font-semibold leading-tight">
                    {e.name}
                  </span>

                  <span className="w-full truncate text-xs tracking-wider text-[#d98aab]">
                    {e.employeeId}
                  </span>
                </button>
              ))}

              {page.length === 1 && (
                <div aria-hidden="true" />
              )}
            </div>
          ))}
        </div>

        {n > 1 && (
          <>
            <Arrow
              side="left"
              label="Previous"
              onClick={() =>
                setIndex((v) => (v - 1 + n) % n)
              }
            />

            <Arrow
              side="right"
              label="Next"
              onClick={() =>
                setIndex((v) => (v + 1) % n)
              }
            />
          </>
        )}
      </div>

      <Dots
        count={n}
        index={visibleIndex}
        onPick={setIndex}
        label="Go to page"
      />

      <p className="d-muted mt-2 text-center text-xs">
        {employees.length} employee
        {employees.length > 1 ? "s" : ""} · click a card to see tasks
      </p>

      <LatestActivity latest={latest} />
    </div>
  );
}

/* =====================================================
   EMPLOYEE STATUS CAROUSEL
===================================================== */

function StatusCarousel({ slides, latest }) {
  const n = slides.length;

  const [index, setIndex] = useState(0);

  const visibleIndex = n > 0 ? index % n : 0;

  useEffect(() => {
    const reduce = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (n < 2 || reduce) {
      return undefined;
    }

    const id = setInterval(() => {
      setIndex((v) => (v + 1) % n);
    }, 3500);

    return () => clearInterval(id);
  }, [n]);

  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl border border-[rgba(243,183,211,.16)]">
        <div
          className="flex transition-transform duration-700 ease-out"
          style={{
            transform: `translateX(-${visibleIndex * 100}%)`,
          }}
        >
          {slides.map((s) => (
            <div
              key={s.label}
              className="relative h-64 min-w-full bg-[#12060f]"
            >
              {s.image ? (
                <img
                  src={s.image}
                  alt={s.label}
                  className="absolute inset-0 h-full w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#38152f] via-[#1b0b24] to-[#12060f]">
                  <div className="text-center">
                    <Sparkles
                      size={42}
                      className="mx-auto mb-3 text-[#d98aab]"
                    />
                    <p className="serif text-xl text-[#f3b7d3]">
                      {s.label}
                    </p>
                  </div>
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-[#12060f] via-[#12060f]/30 to-transparent" />

              <div className="absolute inset-x-0 bottom-0 p-5">
                <p
                  className="text-sm font-semibold tracking-wide"
                  style={{ color: s.color }}
                >
                  {s.label}
                </p>

                <p className="serif text-4xl font-semibold leading-tight">
                  {s.value}
                </p>

                <p className="d-muted text-xs">
                  {s.hint}
                </p>
              </div>
            </div>
          ))}
        </div>

        {n > 1 && (
          <>
            <Arrow
              side="left"
              label="Previous"
              onClick={() =>
                setIndex((v) => (v - 1 + n) % n)
              }
            />

            <Arrow
              side="right"
              label="Next"
              onClick={() =>
                setIndex((v) => (v + 1) % n)
              }
            />
          </>
        )}
      </div>

      <Dots
        count={n}
        index={visibleIndex}
        onPick={setIndex}
        label="Go to slide"
      />

      <LatestActivity latest={latest} />
    </div>
  );
}

/* =====================================================
   MANAGER EMPLOYEE DETAILS
===================================================== */

function EmployeeDetail({ employee, tasks, onClose }) {
  const mine = tasks.filter(
    (t) => getAssigneeId(t) === employee.id
  );

  const n = activeCount(tasks, employee.id);

  const sections = [
    { key: "todo", color: "#f3b7d3" },
    { key: "inprogress", color: "#c4b5fd" },
    { key: "done", color: "#86efac" },
  ];

  return (
    <Modal
      title="Employee Details"
      onClose={onClose}
      wide
    >
      <div className="flex items-center gap-4">
        <Avatar name={employee.name} size={60} />

        <div className="min-w-0">
          <h3 className="serif truncate text-3xl font-semibold leading-tight">
            {employee.name}
          </h3>

          <p className="text-sm tracking-wider text-[#d98aab]">
            {employee.employeeId}
          </p>

          <p className="d-muted text-sm">
            {employee.role}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {employee.skills?.length ? (
          employee.skills.map((s) => (
            <span key={s} className="d-tag">
              {s}
            </span>
          ))
        ) : (
          <span className="d-muted text-xs">
            No skills added
          </span>
        )}
      </div>

      <div className="mt-5">
        <p className="d-muted mb-2 text-sm">
          Active tasks:{" "}
          <span className="font-semibold text-white">
            {n}
          </span>{" "}
          · Total assigned:{" "}
          <span className="font-semibold text-white">
            {mine.length}
          </span>
        </p>

        <CapacityMeter active={n} />
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {sections.map(({ key, color }) => {
          const list = mine.filter(
            (t) => t.status === key
          );

          return (
            <div
              key={key}
              className="rounded-2xl border border-[rgba(243,183,211,.16)] bg-[rgba(18,6,15,.6)] p-3"
            >
              <div className="mb-3 flex items-center justify-between">
                <h4
                  className="serif text-xl font-semibold"
                  style={{ color }}
                >
                  {STATUS_LABEL[key]}
                </h4>

                <span className="d-tag">
                  {list.length}
                </span>
              </div>

              {list.length === 0 ? (
                <p className="d-muted py-4 text-center text-xs">
                  No tasks
                </p>
              ) : (
                <ul className="space-y-2">
                  {list.map((t) => (
                    <li
                      key={t.id}
                      className="rounded-xl border border-[rgba(243,183,211,.14)] bg-[rgba(34,13,28,.85)] p-2.5"
                    >
                      <p className="text-sm font-medium leading-snug">
                        {t.title}
                      </p>

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <PriorityBadge priority={t.priority} />

                        <span
                          className={`flex items-center gap-1 text-xs ${
                            isOverdue(t)
                              ? "font-semibold text-[#fca5a5]"
                              : "d-muted"
                          }`}
                        >
                          <CalendarDays size={12} />
                          {t.dueDate || "No date"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-5 flex justify-end">
        <button
          className="d-btn-ghost"
          onClick={onClose}
        >
          Close
        </button>
      </div>
    </Modal>
  );
}

/* =====================================================
   MAIN DASHBOARD
===================================================== */

export default function PulseDashboard({ onNavigate }) {
  const {
    role,
    me,
    employees,
    tasks,
    activity,
  } = useApp();

  const manager = role === "manager";

  const [, setTick] = useState(0);

  const [loading, setLoading] = useState(false);
  const [seed, setSeed] = useState(0);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    const id = setInterval(() => {
      setTick((v) => v + 1);
    }, 30000);

    return () => clearInterval(id);
  }, []);

  const refresh = () => {
    setLoading(true);

    setTimeout(() => {
      setLoading(false);
      setSeed((s) => s + 1);
    }, 800);
  };

  const todoCount = tasks.filter(
    (t) => t.status === "todo"
  ).length;

  const progressCount = tasks.filter(
    (t) => t.status === "inprogress"
  ).length;

  const doneCount = tasks.filter(
    (t) => t.status === "done"
  ).length;

  const activeTasks = tasks.filter(isActive).length;
  const overdue = tasks.filter(isOverdue).length;

  const workload = manager
    ? employees.length
      ? Math.round(
          employees.reduce(
            (s, e) =>
              s + workloadPct(activeCount(tasks, e.id)),
            0
          ) / employees.length
        )
      : 0
    : workloadPct(activeCount(tasks, me?.id));

  const insight = manager
    ? buildInsight(employees, tasks)
    : personalInsight(tasks, me?.name ?? "there");

  const chartData = manager
    ? employees.map((e) => {
        const n = activeCount(tasks, e.id);

        return {
          name: e.name,
          tasks: n,
          color: capacityState(n).color,
        };
      })
    : [
        {
          name: "To-Do",
          tasks: todoCount,
          color: "#d98aab",
        },
        {
          name: "In Progress",
          tasks: progressCount,
          color: "#a855f7",
        },
        {
          name: "Done",
          tasks: doneCount,
          color: "#22c55e",
        },
      ];

  const kpis = [
    {
      image: IMG.active,
      label: manager ? "Active Tasks" : "My Active Tasks",
      value: activeTasks,
      hint: "Not completed yet",
      color: "#f3b7d3",
    },
    {
      image: IMG.workload,
      label: manager ? "Team Workload" : "My Workload",
      value: `${workload}%`,
      hint: "Based on 5 tasks = 100%",
      color: "#c4b5fd",
    },
    {
      image: IMG.overdue,
      label: "Overdue Alerts",
      value: overdue,
      hint: overdue ? "Needs attention" : "Nothing overdue",
      color: "#fca5a5",
    },
    {
      image: IMG.done,
      label: "Completed",
      value: doneCount,
      hint: "Tasks marked done",
      color: "#86efac",
    },
  ];

  const slides = [
    {
      image: IMG.todo,
      label: "To-Do",
      value: todoCount,
      hint: "Tasks waiting to start",
      color: "#f3b7d3",
    },
    {
      image: IMG.progress,
      label: "In Progress",
      value: progressCount,
      hint: "Tasks being worked on",
      color: "#c4b5fd",
    },
    {
      image: IMG.finished,
      label: "Done",
      value: doneCount,
      hint: "Tasks completed",
      color: "#86efac",
    },
  ];

  const openEmployee =
    employees.find((e) => e.id === openId) || null;

  return (
    <div className="space-y-6">
      {manager && employees.length === 0 && (
        <div className="d-panel flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h3 className="serif text-2xl font-semibold">
              Your team is empty
            </h3>

            <p className="d-muted text-sm">
              Create your first employee account to start assigning tasks.
            </p>
          </div>

          <button
            className="d-btn"
            onClick={() => onNavigate("team")}
          >
            <UserPlus size={16} /> Create First Employee
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <Kpi key={k.label} {...k} />
        ))}
      </div>

      <div className="d-ai-box">
        <div className="flex flex-wrap items-start gap-4">
          <div
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl"
            style={{
              background: "linear-gradient(135deg,#6366f1,#ec4899)",
            }}
          >
            <Sparkles size={22} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs tracking-[0.25em] text-[#c4b5fd]">
              AI PULSE INSIGHT
            </p>

            {loading ? (
              <div className="mt-3 space-y-2">
                <div className="d-shimmer h-5 w-3/4 rounded" />
                <div className="d-shimmer h-4 w-1/2 rounded" />
              </div>
            ) : (
              <>
                <p className="serif mt-1 text-2xl font-semibold leading-snug">
                  <TypingText
                    key={seed}
                    text={insight.headline}
                  />
                </p>

                <ul className="mt-3 flex flex-wrap gap-2">
                  {insight.points.map((p) => (
                    <li key={p} className="d-tag">
                      {p}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <button
            className="d-btn-ghost"
            onClick={refresh}
            disabled={loading}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="d-panel min-w-0 p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="serif text-2xl font-semibold">
              {manager ? "Team Workload" : "My Tasks by Status"}
            </h2>

            <button
              className="d-btn-ghost"
              onClick={() => onNavigate("board")}
            >
              Open Task Board
            </button>
          </div>

          {chartData.length === 0 ? (
            <p className="d-muted py-16 text-center text-sm">
              No employees yet. Add an employee to see workload.
            </p>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{
                    top: 8,
                    right: 8,
                    left: -20,
                    bottom: 0,
                  }}
                >
                  <CartesianGrid
                    stroke="rgba(243,183,211,.1)"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="name"
                    stroke="#c9a5b6"
                    tickLine={false}
                    axisLine={false}
                  />

                  <YAxis
                    allowDecimals={false}
                    stroke="#c9a5b6"
                    tickLine={false}
                    axisLine={false}
                  />

                  <Tooltip
                    cursor={{
                      fill: "rgba(243,183,211,.06)",
                    }}
                    contentStyle={{
                      background: "#1a0b16",
                      border: "1px solid rgba(243,183,211,.2)",
                      borderRadius: 12,
                      color: "#fbeaf2",
                    }}
                  />

                  <Bar
                    dataKey="tasks"
                    radius={[8, 8, 0, 0]}
                  >
                    {chartData.map((d) => (
                      <Cell
                        key={d.name}
                        fill={d.color}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="d-panel min-w-0 p-5">
          <h2 className="serif mb-4 text-2xl font-semibold">
            {manager ? "Team Members" : "Task Status"}
          </h2>

          {manager ? (
            <EmployeeCarousel
              employees={employees}
              latest={activity[0]}
              onOpen={setOpenId}
              onAdd={() => onNavigate("team")}
            />
          ) : (
            <StatusCarousel
              slides={slides}
              latest={activity[0]}
            />
          )}
        </div>
      </div>

      {manager && openEmployee && (
        <EmployeeDetail
          employee={openEmployee}
          tasks={tasks}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

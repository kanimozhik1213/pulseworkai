import {
  MAX_TASKS,
  STATUS_LABEL,
  futureDate,
  today,
  getAssigneeId,
  isActive,
  isOverdue,
  activeCount,
  workloadPct,
  capacityState,
  relTime,
  aiAssign,
  generateSubtasks,
  buildInsight,
} from "../../src/components/dashboard/data";

const employees = [
  { id: "e1", name: "Karthik", skills: ["React", "Tailwind"] },
  { id: "e2", name: "Priya", skills: ["UI/UX", "Figma"] },
  { id: "e3", name: "Arjun", skills: ["Node.js", "API"] },
  { id: "e4", name: "Divya", skills: ["Python", "Pandas"] },
];

const task = (overrides = {}) => ({
  id: "t",
  title: "Task",
  status: "todo",
  assignedTo: "e1",
  dueDate: "",
  priority: "Medium",
  ...overrides,
});

describe("dates", () => {
  it("today() is a YYYY-MM-DD string", () => {
    expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("futureDate moves the date forward and backward", () => {
    expect(futureDate(1) > today()).toBe(true);
    expect(futureDate(-1) < today()).toBe(true);
    expect(futureDate(0)).toBe(today());
  });
});

describe("STATUS_LABEL", () => {
  it("has a label for every status", () => {
    expect(STATUS_LABEL).toEqual({
      todo: "To-Do",
      inprogress: "In Progress",
      pending_approval: "Pending Approval",
      revision_requested: "Correction Requested",
      done: "Done",
    });
  });
});

describe("getAssigneeId", () => {
  it("reads assignedTo first, then assigneeId", () => {
    expect(getAssigneeId({ assignedTo: "a" })).toBe("a");
    expect(getAssigneeId({ assigneeId: "b" })).toBe("b");
    expect(getAssigneeId({ assignedTo: "a", assigneeId: "b" })).toBe("a");
  });

  it("returns null when nobody is assigned", () => {
    expect(getAssigneeId({})).toBeNull();
  });
});

describe("isActive / isOverdue", () => {
  it("done tasks are not active", () => {
    expect(isActive(task({ status: "todo" }))).toBe(true);
    expect(isActive(task({ status: "inprogress" }))).toBe(true);
    expect(isActive(task({ status: "done" }))).toBe(false);
  });

  it("a past due active task is overdue", () => {
    expect(isOverdue(task({ dueDate: futureDate(-2) }))).toBe(true);
  });

  it("a done task is never overdue", () => {
    expect(isOverdue(task({ status: "done", dueDate: futureDate(-2) }))).toBe(false);
  });

  it("future, today and missing due dates are not overdue", () => {
    expect(isOverdue(task({ dueDate: futureDate(3) }))).toBe(false);
    expect(isOverdue(task({ dueDate: today() }))).toBe(false);
    expect(isOverdue(task({ dueDate: "" }))).toBe(false);
  });
});

describe("activeCount", () => {
  it("counts only active tasks of that employee", () => {
    const tasks = [
      task({ assignedTo: "e1", status: "todo" }),
      task({ assignedTo: "e1", status: "inprogress" }),
      task({ assignedTo: "e1", status: "done" }),
      task({ assignedTo: "e2", status: "todo" }),
    ];

    expect(activeCount(tasks, "e1")).toBe(2);
    expect(activeCount(tasks, "e2")).toBe(1);
    expect(activeCount(tasks, "e3")).toBe(0);
  });

  it("works with an empty list", () => {
    expect(activeCount([], "e1")).toBe(0);
    expect(activeCount(undefined, "e1")).toBe(0);
  });
});

describe("workloadPct", () => {
  it("uses MAX_TASKS as 100%", () => {
    expect(MAX_TASKS).toBe(5);
    expect(workloadPct(0)).toBe(0);
    expect(workloadPct(1)).toBe(20);
    expect(workloadPct(3)).toBe(60);
    expect(workloadPct(5)).toBe(100);
  });

  it("never goes above 100", () => {
    expect(workloadPct(8)).toBe(100);
  });
});

describe("capacityState", () => {
  it("0 to 2 tasks is Available", () => {
    expect(capacityState(0)).toMatchObject({ key: "free", label: "Available" });
    expect(capacityState(2)).toMatchObject({ key: "free", color: "#22c55e" });
  });

  it("3 and 4 tasks is Busy", () => {
    expect(capacityState(3)).toMatchObject({ key: "busy", label: "Busy" });
    expect(capacityState(4)).toMatchObject({ key: "busy", color: "#eab308" });
  });

  it("more than 4 tasks is Overloaded", () => {
    expect(capacityState(5)).toMatchObject({ key: "over", label: "Overloaded" });
    expect(capacityState(9)).toMatchObject({ key: "over", color: "#ef4444" });
  });
});

describe("relTime", () => {
  const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();

  it("returns an empty string for a missing date", () => {
    expect(relTime(null)).toBe("");
    expect(relTime(undefined)).toBe("");
  });

  it("formats just now, minutes, hours and days", () => {
    expect(relTime(new Date().toISOString())).toBe("just now");
    expect(relTime(ago(5))).toBe("5m ago");
    expect(relTime(ago(120))).toBe("2h ago");
    expect(relTime(ago(3 * 1440))).toBe("3d ago");
  });
});

describe("aiAssign", () => {
  it("returns null when there are no employees", () => {
    expect(aiAssign({ title: "Anything" }, [], [])).toBeNull();
  });

  it("matches a design task to the designer", () => {
    const result = aiAssign({ title: "Design login screen in Figma" }, employees, []);

    expect(result.employee.name).toBe("Priya");
    expect(result.message).toContain("Assigned to Priya");
    expect(result.message).toContain("Figma");
    expect(result.message).toContain("lowest workload at 0%");
  });

  it("matches an API task to the backend developer", () => {
    const result = aiAssign({ title: "Build REST API" }, employees, []);
    expect(result.employee.name).toBe("Arjun");
  });

  it("uses tags as well as the title", () => {
    const result = aiAssign({ title: "Task", tags: ["python"] }, employees, []);
    expect(result.employee.name).toBe("Divya");
  });

  it("picks the least busy employee when no skill matches", () => {
    const busy = [
      { id: "a", name: "Busy", skills: ["Go"] },
      { id: "b", name: "Free", skills: ["Rust"] },
    ];
    const tasks = [
      task({ assignedTo: "a" }),
      task({ assignedTo: "a" }),
    ];

    const result = aiAssign({ title: "Prepare slides" }, busy, tasks);

    expect(result.employee.name).toBe("Free");
    expect(result.message).toContain("No direct skill match");
  });

  it("avoids an overloaded employee even with the same skill", () => {
    const team = [
      { id: "a", name: "Overloaded", skills: ["React"] },
      { id: "b", name: "Available", skills: ["React"] },
    ];
    const tasks = [
      ...Array.from({ length: 5 }, () => task({ assignedTo: "a" })),
      task({ assignedTo: "b" }),
    ];

    const result = aiAssign({ title: "Build React page" }, team, tasks);

    expect(result.employee.name).toBe("Available");
  });
});

describe("generateSubtasks", () => {
  it("returns 4 subtasks for every kind of task", () => {
    [
      "Design a logo",
      "Create REST API",
      "Fix login bug",
      "Clean the data",
      "Write documentation",
    ].forEach((title) => {
      expect(generateSubtasks(title)).toHaveLength(4);
    });
  });

  it("picks steps based on the title", () => {
    expect(generateSubtasks("Design a logo")[0]).toBe("Collect references and requirements");
    expect(generateSubtasks("Create REST API")[0]).toBe("Define endpoints and schema");
    expect(generateSubtasks("Fix login bug")[0]).toBe("Reproduce the issue");
    expect(generateSubtasks("Clean the data")[0]).toBe("Collect and clean data");
    expect(generateSubtasks("Write documentation")[0]).toBe("Understand requirements");
  });

  it("works without a title", () => {
    expect(generateSubtasks()).toHaveLength(4);
  });
});

describe("buildInsight", () => {
  it("asks for the first employee when the team is empty", () => {
    expect(buildInsight([], [])).toEqual({
      headline: "Add your first employee to start assigning tasks.",
      points: [],
    });
  });

  it("asks for the first task when there are none", () => {
    expect(buildInsight(employees, []).headline).toBe(
      "No tasks yet. Create the first task and assign it to your team."
    );
  });

  it("warns about an overloaded employee first", () => {
    const tasks = Array.from({ length: 5 }, (_, i) =>
      task({ id: `t${i}`, assignedTo: "e1" })
    );

    const { headline, points } = buildInsight(employees, tasks);

    expect(headline).toContain("Karthik is overloaded with 5 active tasks");
    expect(points.some((p) => p.startsWith("Busiest: Karthik"))).toBe(true);
  });

  it("reports overdue tasks", () => {
    const tasks = [task({ title: "Late work", dueDate: futureDate(-2) })];

    const { headline, points } = buildInsight(employees, tasks);

    expect(headline).toContain("1 overdue task detected");
    expect(headline).toContain("Late work");
    expect(points.some((p) => p.startsWith("Overdue:"))).toBe(true);
  });

  it("says the team is on track when everything is fine", () => {
    const tasks = [task({ dueDate: futureDate(5) })];

    expect(buildInsight(employees, tasks).headline).toBe(
      "Team is on track. No bottlenecks detected."
    );
  });

  it("counts unassigned and high priority tasks", () => {
    const tasks = [
      task({ assignedTo: null, priority: "High", dueDate: futureDate(5) }),
    ];

    const { points } = buildInsight(employees, tasks);

    expect(points).toContain("1 unassigned task");
    expect(points).toContain("1 high-priority task still in To-Do");
  });
});
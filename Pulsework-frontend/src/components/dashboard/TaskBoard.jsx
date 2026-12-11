import { useEffect, useState, useCallback } from "react";

import {
  LayoutGrid,
  List,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  UserCheck,
  UserX,
  RefreshCw,
  Users,
  CheckCircle2,
  MessageSquareWarning,
  Clock,
  Send,
  Pencil,
  FolderKanban,
  X,
} from "lucide-react";

import { useApp } from "./AppContext";
import { Avatar, Modal, PriorityBadge } from "./ui";
import CreateTaskModal from "./CreateTaskModal";
import { isOverdue, STATUS_LABEL } from "./data";
import api from "../../config/api";

/* =====================================================
   TASK BOARD COLUMNS
===================================================== */

const COLS = [
  { key: "todo", label: "To-Do" },
  { key: "inprogress", label: "In Progress" },
  { key: "pending_approval", label: "Pending Approval" },
  { key: "revision_requested", label: "Changes Requested" },
  { key: "done", label: "Done" },
];

/* =====================================================
   HELPERS
===================================================== */

function getEmployeesFromResponse(response) {
  const data = response?.data;

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.employees)) return data.employees;
  if (Array.isArray(data?.pendingEmployees)) return data.pendingEmployees;
  if (Array.isArray(data?.data)) return data.data;

  return [];
}

function getApiError(error) {
  const message = error?.response?.data?.message;

  return typeof message === "string"
    ? message
    : "Something went wrong. Please try again.";
}

function getTaskId(task) {
  return task?.id || task?._id;
}

/* =====================================================
   EMPLOYEE REGISTRATION APPROVAL MANAGEMENT
===================================================== */

function EmployeeApprovals() {
  // IMPORTANT: Refresh the shared AppContext employee lists.
  const {
    reloadEmployees: reloadAppEmployees,
    reloadProjectEmployees,
  } = useApp();

  const [pendingRequests, setPendingRequests] = useState([]);
  const [pendingEmployees, setPendingEmployees] = useState([]);
  const [approvedEmployees, setApprovedEmployees] = useState([]);
  const [drafts, setDrafts] = useState({});

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  /* =========================================
     LOAD REGISTRATION REQUESTS AND EMPLOYEES
  ========================================= */

  const loadEmployees = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [requestResponse, pendingEmpResponse, approvedResponse] =
        await Promise.all([
          api.get("/employees/registration-requests"),
          api.get("/employees/pending"),
          api.get("/employees"),
        ]);

      const requests = Array.isArray(
        requestResponse?.data?.requests
      )
        ? requestResponse.data.requests
        : [];

      const pendingAccountList = getEmployeesFromResponse(pendingEmpResponse);
      const approved = getEmployeesFromResponse(approvedResponse);

      setPendingRequests(
        requests.filter(
          (request) => request.status === "pending"
        )
      );

      setPendingEmployees(pendingAccountList);

      setApprovedEmployees(
        approved.filter(
          (employee) =>
            employee.accountRole !== "manager" &&
            employee.approvalStatus !== "pending" &&
            employee.approvalStatus !== "rejected"
        )
      );

      setDrafts((previous) => {
        const updated = { ...previous };

        requests.forEach((request) => {
          const id = request._id;

          if (!updated[id]) {
            updated[id] = {
              employeeId: "",
              password: "",
            };
          }
        });

        return updated;
      });
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadEmployees();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loadEmployees]);

  /* =========================================
     UPDATE MANAGER INPUTS
  ========================================= */

  const updateDraft = (id, field, value) => {
    setDrafts((previous) => ({
      ...previous,
      [id]: {
        ...previous[id],
        [field]: value,
      },
    }));
  };

  /* =========================================
     APPROVE REGISTRATION REQUEST
  ========================================= */

  const handleApprove = async (request) => {
    const id = request._id;
    const draft = drafts[id] || {};

    const employeeId = draft.employeeId?.trim();
    const password = draft.password;

    if (!employeeId || !password) {
      setError("Please enter Employee ID and password.");
      setMessage("");
      return;
    }

    try {
      setBusyId(id);
      setError("");
      setMessage("");

      await api.post(
        `/employees/registration-requests/${id}/approve`,
        {
          employeeId,
          password,
        }
      );

      setMessage(
        `${request.name} has been approved successfully.`
      );

      setDrafts((previous) => ({
        ...previous,
        [id]: {
          employeeId: "",
          password: "",
        },
      }));

      // Refresh all employee lists after approval.
      // 1. Local registration and approved employee lists.
      // 2. Shared AppContext employees used by Quick Create.
      // 3. Project employees used by project member selection.
      await Promise.all([
        loadEmployees(),
        reloadAppEmployees(),
        reloadProjectEmployees(),
      ]);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setBusyId("");
    }
  };

  /* =========================================
     REJECT REGISTRATION REQUEST
  ========================================= */

  const handleReject = async (request) => {
    const id = request._id;

    try {
      setBusyId(id);
      setError("");
      setMessage("");

      await api.patch(
        `/employees/registration-requests/${id}/reject`
      );

      setMessage(
        `${request.name} registration has been rejected.`
      );

      await loadEmployees();
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setBusyId("");
    }
  };

  /* =========================================
     APPROVE / REJECT PENDING EMPLOYEE ACCOUNT
  ========================================= */

  const handleEmployeeDecision = async (employee, action) => {
    const id = employee._id || employee.id;

    try {
      setBusyId(id);
      setError("");
      setMessage("");

      const response = await api.patch(`/employees/${id}/${action}`);

      setMessage(
        response?.data?.message ||
          `${employee.name} has been ${action === "approve" ? "approved" : "rejected"}.`
      );

      await Promise.all([
        loadEmployees(),
        reloadAppEmployees(),
        reloadProjectEmployees(),
      ]);
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setBusyId("");
    }
  };

  const totalPendingCount =
    pendingEmployees.length + pendingRequests.length;

  /* =========================================
     REGISTRATION APPROVAL UI
  ========================================= */

  return (
    <div className="space-y-5">

      {/* EMPLOYEE MANAGEMENT HEADER */}

      <div className="d-panel p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.25em] text-[#d98aab]">
              EMPLOYEE MANAGEMENT
            </p>

            <h2 className="serif mt-1 text-3xl font-semibold">
              Employee Approvals
            </h2>

            <p className="d-muted mt-1 text-sm">
              Review employee registration requests and manage approved accounts.
            </p>
          </div>

          <button
            type="button"
            className="d-btn-ghost"
            onClick={loadEmployees}
            disabled={loading || Boolean(busyId)}
          >
            <RefreshCw
              size={15}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {/* STATISTICS */}

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-amber-400/20 bg-amber-500/10 p-4">
            <p className="text-sm text-amber-300">
              Pending Registrations
            </p>

            <p className="mt-1 text-3xl font-semibold text-white">
              {totalPendingCount}
            </p>
          </div>

          <div className="rounded-xl border border-green-400/20 bg-green-500/10 p-4">
            <p className="text-sm text-green-300">
              Approved Employees
            </p>

            <p className="mt-1 text-3xl font-semibold text-white">
              {approvedEmployees.length}
            </p>
          </div>
        </div>

        {/* ERROR MESSAGE */}

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm text-[#fca5a5]"
          >
            {error}
          </p>
        )}

        {/* SUCCESS MESSAGE */}

        {message && (
          <p
            role="status"
            className="mt-4 rounded-xl border border-green-400/30 bg-green-500/10 p-3 text-sm text-green-300"
          >
            {message}
          </p>
        )}
      </div>

      {/* PENDING REGISTRATION REQUESTS */}

      <section className="d-panel p-5 md:p-6">
        <div className="mb-5 flex items-center gap-2">
          <UserCheck size={20} className="text-amber-300" />

          <h2 className="serif text-2xl font-semibold">
            Pending Registration Requests
          </h2>

          <span className="d-tag">
            {totalPendingCount}
          </span>
        </div>

        {loading ? (
          <p className="d-muted py-6 text-center">
            Loading registration requests...
          </p>
        ) : totalPendingCount === 0 ? (
          <div className="rounded-xl border border-dashed border-[rgba(243,183,211,.22)] p-7 text-center">
            <UserCheck
              size={28}
              className="mx-auto mb-2 text-[#d98aab]"
            />

            <p className="serif text-xl font-semibold">
              No Pending Registration Requests
            </p>

            <p className="d-muted mt-1 text-sm">
              New employee registration requests will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pendingEmployees.map((employee) => {
              const id = employee._id || employee.id;
              const isBusy = busyId === id;

              return (
                <div key={id} className="d-card">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold">
                        {employee.name || "Name not provided"}
                      </h3>

                      <p className="d-muted mt-1 text-sm">
                        ID: {employee.employeeId || "Not assigned"}
                        {employee.email ? ` · ${employee.email}` : ""}
                      </p>

                      <p className="mt-2 text-sm text-[#f3b7d3]">
                        Role:{" "}
                        <span className="font-semibold">
                          {employee.role || "Not specified"}
                        </span>
                      </p>

                      {employee.skills?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {employee.skills.map((skill) => (
                            <span key={skill} className="d-tag">
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="d-muted mt-2 text-xs">
                        Registered:{" "}
                        {employee.createdAt
                          ? new Date(employee.createdAt).toLocaleString()
                          : "Date unavailable"}
                      </p>
                    </div>

                    <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-300">
                      Pending
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[rgba(243,183,211,.12)] pt-3">
                    <button
                      type="button"
                      className="d-btn-ghost"
                      disabled={isBusy}
                      onClick={() => handleEmployeeDecision(employee, "reject")}
                    >
                      <UserX size={15} />
                      {isBusy ? "Processing..." : "Reject"}
                    </button>

                    <button
                      type="button"
                      className="d-btn"
                      disabled={isBusy}
                      onClick={() => handleEmployeeDecision(employee, "approve")}
                    >
                      <UserCheck size={15} />
                      {isBusy ? "Processing..." : "Approve Employee"}
                    </button>
                  </div>
                </div>
              );
            })}

            {pendingRequests.map((request) => {
              const id = request._id;

              const draft = drafts[id] || {
                employeeId: "",
                password: "",
              };

              const isBusy = busyId === id;

              return (
                <div key={id} className="d-card">

                  {/* REQUEST DETAILS */}

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold">
                        {request.name || "Name not provided"}
                      </h3>

                      <p className="d-muted mt-1 text-sm">
                        {request.email}
                      </p>

                      <p className="mt-2 text-sm text-[#f3b7d3]">
                        Requested Role:{" "}
                        <span className="font-semibold">
                          {request.role || "Not specified"}
                        </span>
                      </p>

                      <p className="d-muted mt-1 text-xs">
                        Submitted:{" "}
                        {request.createdAt
                          ? new Date(request.createdAt).toLocaleString()
                          : "Date unavailable"}
                      </p>
                    </div>

                    <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-300">
                      Pending
                    </span>
                  </div>

                  {/* MANAGER ASSIGNS LOGIN CREDENTIALS */}

                  <div className="mt-4 rounded-xl border border-[rgba(243,183,211,.12)] bg-black/10 p-4">
                    <p className="mb-3 text-sm font-semibold text-[#f3b7d3]">
                      Assign Employee Login Credentials
                    </p>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          className="d-label"
                          htmlFor={`employee-id-${id}`}
                        >
                          Employee ID
                        </label>

                        <input
                          id={`employee-id-${id}`}
                          className="d-field"
                          placeholder="Example: EMP001"
                          value={draft.employeeId}
                          disabled={isBusy}
                          onChange={(event) =>
                            updateDraft(
                              id,
                              "employeeId",
                              event.target.value
                            )
                          }
                        />
                      </div>

                      <div>
                        <label
                          className="d-label"
                          htmlFor={`employee-password-${id}`}
                        >
                          Employee Password
                        </label>

                        <input
                          id={`employee-password-${id}`}
                          type="password"
                          className="d-field"
                          placeholder="Create employee password"
                          value={draft.password}
                          disabled={isBusy}
                          onChange={(event) =>
                            updateDraft(
                              id,
                              "password",
                              event.target.value
                            )
                          }
                        />
                      </div>
                    </div>

                    <p className="d-muted mt-2 text-xs">
                      The employee will use these credentials to log in.
                    </p>
                  </div>

                  {/* APPROVE / REJECT BUTTONS */}

                  <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[rgba(243,183,211,.12)] pt-3">
                    <button
                      type="button"
                      className="d-btn-ghost"
                      disabled={isBusy}
                      onClick={() => handleReject(request)}
                    >
                      <UserX size={15} />
                      {isBusy ? "Processing..." : "Reject"}
                    </button>

                    <button
                      type="button"
                      className="d-btn"
                      disabled={isBusy}
                      onClick={() => handleApprove(request)}
                    >
                      <UserCheck size={15} />
                      {isBusy ? "Processing..." : "Approve Employee"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* APPROVED EMPLOYEES */}

      <section className="d-panel p-5 md:p-6">
        <div className="mb-5 flex items-center gap-2">
          <Users size={20} className="text-green-300" />

          <h2 className="serif text-2xl font-semibold">
            Approved Employees
          </h2>

          <span className="d-tag">
            {approvedEmployees.length}
          </span>
        </div>

        {loading ? (
          <p className="d-muted py-6 text-center">
            Loading approved employees...
          </p>
        ) : approvedEmployees.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[rgba(243,183,211,.22)] p-7 text-center">
            <Users
              size={28}
              className="mx-auto mb-2 text-[#d98aab]"
            />

            <p className="serif text-xl font-semibold">
              No Approved Employees Yet
            </p>

            <p className="d-muted mt-1 text-sm">
              Approved registrations will appear here.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {approvedEmployees.map((employee) => (
              <div
                key={employee._id || employee.id}
                className="d-card flex items-center gap-3"
              >
                <Avatar
                  name={employee.name}
                  size={42}
                  imageUrl={employee.profileImage?.url || ""}
                />

                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold">
                    {employee.name}
                  </h3>

                  <p className="d-muted truncate text-xs">
                    {employee.email || "No email"}
                  </p>

                  <p className="mt-1 text-xs text-[#f3b7d3]">
                    {employee.employeeId || "No Employee ID"} ·{" "}
                    {employee.role || "No Job Role"}
                  </p>
                </div>

                <span className="rounded-full border border-green-400/30 bg-green-500/10 px-2 py-1 text-xs text-green-300">
                  Approved
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/* =====================================================
   TASK CARD
===================================================== */

function TaskCard({ task, onTaskAction, onEditTask }) {
  const {
    employees,
    moveTask,
    deleteTask,
    toggleSubtask,
    canEdit,
    role,
  } = useApp();

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [showRevisionForm, setShowRevisionForm] = useState(false);
  const [correctionMessage, setCorrectionMessage] = useState("");

  const owner = employees.find(
    (employee) => employee.id === task.assignedTo
  );

  const editable = canEdit(task);
  const taskId = getTaskId(task);

  const overdue = isOverdue(task);

  const isPending = task.status === "pending_approval";
  const isRevision = task.status === "revision_requested";

  const handleApprove = async () => {
    try {
      setBusy(true);
      setActionError("");

      await api.post(`/tasks/${taskId}/approve`);

      onTaskAction("Task approved successfully.");
    } catch (error) {
      setActionError(getApiError(error));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenRevisionForm = () => {
    setActionError("");
    setCorrectionMessage("");
    setShowRevisionForm(true);
  };

  const handleRequestChanges = async () => {
    const message = correctionMessage.trim();

    if (!message) {
      setActionError("Please enter the changes required from the employee.");
      return;
    }

    try {
      setBusy(true);
      setActionError("");

      await api.post(`/tasks/${taskId}/revision`, {
        message,
      });

      setShowRevisionForm(false);
      setCorrectionMessage("");

      onTaskAction(
        "Changes requested successfully. The employee has been notified."
      );
    } catch (error) {
      setActionError(getApiError(error));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async () => {
    try {
      setBusy(true);
      setActionError("");

      await api.post(`/tasks/${taskId}/submit`);

      onTaskAction("Task submitted for manager approval.");
    } catch (error) {
      setActionError(getApiError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="d-card"
      draggable={role === "manager" && editable && !isPending}
      onDragStart={(event) =>
        event.dataTransfer.setData("text/plain", taskId)
      }
      style={{
        cursor:
          role === "manager" && editable && !isPending
            ? "grab"
            : "default",
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[0.95rem] font-semibold leading-snug">
          {task.title}
        </h3>

        <PriorityBadge priority={task.priority} />
      </div>

      {task.description && (
        <p className="d-muted mt-1 text-xs">
          {task.description}
        </p>
      )}

      {task.tags?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {task.tags.map((tag) => (
            <span key={tag} className="d-tag">
              {tag}
            </span>
          ))}
        </div>
      )}

      {task.subtasks?.length > 0 && (
        <ul className="mt-3 space-y-1">
          {task.subtasks.map((subtask) => (
            <li
              key={subtask.id}
              className="flex items-center gap-2 text-xs"
            >
              <input
                type="checkbox"
                checked={subtask.done}
                disabled={!editable}
                onChange={() =>
                  toggleSubtask(taskId, subtask.id)
                }
                className="accent-[#ff4d9d]"
              />

              <span
                className={
                  subtask.done ? "d-muted line-through" : ""
                }
              >
                {subtask.text}
              </span>
            </li>
          ))}
        </ul>
      )}

      {isRevision && (
        <div className="mt-3 rounded-xl border border-orange-400/30 bg-orange-500/10 p-3">
          <div className="flex items-center gap-2 text-orange-300">
            <MessageSquareWarning size={16} />
            <span className="text-xs font-semibold">
              Changes Requested
            </span>
          </div>

          <p className="mt-2 whitespace-pre-wrap text-sm text-orange-100">
            {task.correctionMessage ||
              "Please review the task and make the required changes."}
          </p>
        </div>
      )}

      {isPending && (
        <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3">
          <div className="flex items-center gap-2 text-amber-300">
            <Clock size={16} />
            <span className="text-xs font-semibold">
              Waiting for manager approval
            </span>
          </div>

          <p className="mt-1 text-xs text-amber-100/80">
            {role === "manager"
              ? "Review the employee's submission below."
              : "Your work has been submitted successfully. Please wait for your manager."}
          </p>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 text-xs">
        <span
          className={`flex items-center gap-1 ${
            overdue ? "font-semibold text-[#fca5a5]" : "d-muted"
          }`}
        >
          <CalendarDays size={13} />
          {task.dueDate || "No date"}
          {overdue && " (overdue)"}
        </span>

        <span className="flex items-center gap-1.5">
          {owner ? (
            <Avatar name={owner.name} size={22} />
          ) : (
            <span className="grid h-[22px] w-[22px] place-items-center rounded-full border border-dashed border-[#d98aab] text-[10px]">
              ?
            </span>
          )}

          <span className="d-muted">
            {owner ? owner.name : "Unassigned"}
          </span>
        </span>
      </div>

      {role === "manager" && isPending && (
        <div className="mt-4 space-y-2 border-t border-[rgba(243,183,211,.12)] pt-3">
          <button
            type="button"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-500 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={handleApprove}
            disabled={busy || showRevisionForm}
          >
            <CheckCircle2 size={16} />
            {busy ? "Processing..." : "Approve Task"}
          </button>

          {!showRevisionForm ? (
            <button
              type="button"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-400/30 bg-orange-500/10 px-4 py-2.5 text-sm font-semibold text-orange-300 transition hover:bg-orange-500/20 disabled:opacity-50"
              onClick={handleOpenRevisionForm}
              disabled={busy}
            >
              <MessageSquareWarning size={16} />
              Request Changes
            </button>
          ) : (
            <div className="rounded-xl border border-orange-400/30 bg-orange-500/10 p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-orange-300">
                  <MessageSquareWarning size={17} />
                  <span className="text-sm font-semibold">
                    Request Changes
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowRevisionForm(false);
                    setCorrectionMessage("");
                    setActionError("");
                  }}
                  disabled={busy}
                  className="rounded-lg p-1 text-orange-200 hover:bg-orange-500/20 disabled:opacity-50"
                  aria-label="Close correction form"
                >
                  <X size={17} />
                </button>
              </div>

              <label
                htmlFor={`correction-${taskId}`}
                className="mb-2 block text-xs font-medium text-orange-100"
              >
                Explain what the employee needs to correct
              </label>

              <textarea
                id={`correction-${taskId}`}
                rows={4}
                value={correctionMessage}
                onChange={(event) =>
                  setCorrectionMessage(event.target.value)
                }
                placeholder="Example: Please improve the Figma wireframes, correct the alignment and update the design..."
                disabled={busy}
                className="w-full resize-y rounded-xl border border-orange-300/20 bg-[#190d1b] px-3 py-3 text-sm text-white outline-none placeholder:text-[#b99aaa] focus:border-orange-300/60 disabled:opacity-60"
              />

              <p className="mt-2 text-xs text-orange-100/70">
                The employee will receive these instructions.
              </p>

              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className="d-btn-ghost"
                  onClick={() => {
                    setShowRevisionForm(false);
                    setCorrectionMessage("");
                    setActionError("");
                  }}
                  disabled={busy}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleRequestChanges}
                  disabled={busy || !correctionMessage.trim()}
                  className="flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send size={15} />
                  {busy ? "Sending..." : "Send Request"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {role === "employee" &&
        editable &&
        (task.status === "inprogress" || isRevision) && (
          <button
            type="button"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#b8386d] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d94d87] disabled:opacity-50"
            onClick={handleSubmit}
            disabled={busy}
          >
            <Send size={16} />
            {busy
              ? "Submitting..."
              : isRevision
                ? "Resubmit for Approval"
                : "Submit for Approval"}
          </button>
        )}

      {editable &&
        !isPending &&
        !isRevision &&
        task.status !== "done" && (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[rgba(243,183,211,.12)] pt-3">
            {role === "employee" && task.status === "todo" ? (
              <button
                type="button"
                className="d-btn-ghost !px-3 !py-1 text-xs"
                onClick={() => moveTask(taskId, "inprogress")}
              >
                Start Task <ChevronRight size={14} />
              </button>
            ) : (
              role === "manager" && (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    className="d-btn-ghost !px-2 !py-1 text-xs"
                    onClick={() => moveTask(taskId, "todo")}
                    disabled={task.status === "todo"}
                    title="Move to To-Do"
                  >
                    <ChevronLeft size={14} />
                  </button>

                  <button
                    type="button"
                    className="d-btn-ghost !px-3 !py-1 text-xs"
                    onClick={() =>
                      moveTask(
                        taskId,
                        task.status === "todo" ? "inprogress" : "done"
                      )
                    }
                  >
                    {task.status === "todo"
                      ? "Move to In Progress"
                      : "Move to Done"}
                    <ChevronRight size={14} />
                  </button>
                </div>
              )
            )}

            {role === "manager" && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="rounded-full p-1.5 text-[#c9a5b6] hover:bg-white/10 hover:text-white"
                  onClick={() => onEditTask?.(task)}
                  title="Edit or reassign task"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="rounded-full p-1.5 text-[#c9a5b6] hover:bg-white/10 hover:text-[#fca5a5]"
                  onClick={() => deleteTask(taskId)}
                  title="Delete task"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            )}
          </div>
        )}

      {role === "manager" && task.status === "done" && (
        <div className="mt-3 flex justify-end gap-1 border-t border-[rgba(243,183,211,.12)] pt-3">
          <button
            type="button"
            className="rounded-full p-1.5 text-[#c9a5b6] hover:bg-white/10 hover:text-white"
            onClick={() => onEditTask?.(task)}
            title="Edit or reassign task"
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="rounded-full p-1.5 text-[#c9a5b6] hover:bg-white/10 hover:text-[#fca5a5]"
            onClick={() => deleteTask(taskId)}
            title="Delete task"
          >
            <Trash2 size={15} />
          </button>
        </div>
      )}

      {actionError && (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-red-400/30 bg-red-500/10 p-2 text-xs text-red-300"
        >
          {actionError}
        </p>
      )}
    </div>
  );
}

/* =====================================================
   EDIT / REASSIGN TASK MODAL (MANAGER)
===================================================== */

function EditTaskModal({ task, employees, onClose, onSave }) {
  const assignableEmployees = employees.filter(
    (e) => e.accountRole !== "manager"
  );

  const [form, setForm] = useState({
    title: task.title || "",
    description: task.description || "",
    priority: task.priority || "Medium",
    dueDate: task.dueDate || "",
    assignedTo: task.assignedTo || "",
    status: task.status || "todo",
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (form.title.trim().length < 3) {
      setError("Task title must contain at least 3 characters.");
      return;
    }

    setBusy(true);
    setError("");

    const result = await onSave(getTaskId(task), {
      title: form.title.trim(),
      description: form.description.trim(),
      priority: form.priority,
      dueDate: form.dueDate,
      assignedTo: form.assignedTo || null,
      status: form.status,
    });

    setBusy(false);

    if (!result?.success) {
      setError(result?.message || "Unable to update task.");
      return;
    }

    onClose();
  };

  return (
    <Modal title="Edit / Reassign Task" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="d-label">Task Title</label>
          <input
            className="d-field"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            required
          />
        </div>

        <div>
          <label className="d-label">Description</label>
          <textarea
            className="d-field min-h-[80px]"
            value={form.description}
            onChange={(e) =>
              setForm((p) => ({ ...p, description: e.target.value }))
            }
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="d-label">Priority</label>
            <select
              className="d-field"
              value={form.priority}
              onChange={(e) =>
                setForm((p) => ({ ...p, priority: e.target.value }))
              }
            >
              <option>Low</option>
              <option>Medium</option>
              <option>High</option>
            </select>
          </div>

          <div>
            <label className="d-label">Status</label>
            <select
              className="d-field"
              value={form.status}
              onChange={(e) =>
                setForm((p) => ({ ...p, status: e.target.value }))
              }
            >
              {COLS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="d-label">Due Date</label>
            <input
              type="date"
              className="d-field"
              value={form.dueDate}
              onChange={(e) =>
                setForm((p) => ({ ...p, dueDate: e.target.value }))
              }
            />
          </div>
        </div>

        <div>
          <label className="d-label">Assign To</label>
          <select
            className="d-field"
            value={form.assignedTo}
            onChange={(e) =>
              setForm((p) => ({ ...p, assignedTo: e.target.value }))
            }
          >
            <option value="">Open Task (Unassigned)</option>
            {assignableEmployees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.employeeId})
              </option>
            ))}
          </select>
        </div>

        {error && <p className="ml-2 text-sm text-[#ff9bb8]">{error}</p>}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            className="d-btn-ghost"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button type="submit" className="d-btn" disabled={busy}>
            {busy ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* =====================================================
   MAIN TASK BOARD
===================================================== */

const TEAM_STATUS_OPTIONS = [
  { value: "todo", label: "To Do" },
  { value: "inprogress", label: "In Progress" },
  { value: "review", label: "In Review" },
  { value: "done", label: "Completed" },
];

export default function TaskBoard({ selectedStatus = "all", onShowAll }) {
  const {
    role,
    me,
    employees,
    visibleTasks,
    groupProjects = [],
    moveTask,
    updateTask,
    updateTeamTaskStatus,
    reloadTasks,
    canEdit,
  } = useApp();

  const [mode, setMode] = useState("kanban");
  const [creating, setCreating] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [over, setOver] = useState(null);
  const [notice, setNotice] = useState(null);
  const [statusFilter, setStatusFilter] = useState(selectedStatus || "all");
  const [prevSelectedStatus, setPrevSelectedStatus] = useState(selectedStatus);
  const [searchTerm, setSearchTerm] = useState("");
  const [busyTeamTaskId, setBusyTeamTaskId] = useState("");

  if (selectedStatus !== prevSelectedStatus) {
    setPrevSelectedStatus(selectedStatus);
    setStatusFilter(selectedStatus || "all");
  }

  const handleTaskAction = async (message) => {
    setNotice({ type: "ok", text: message });
    await reloadTasks();
    window.setTimeout(() => {
      setNotice(null);
    }, 4000);
  };

  const filteredTasks = visibleTasks.filter((task) => {
    if (statusFilter === "overdue" && !isOverdue(task)) return false;
    if (
      statusFilter !== "all" &&
      statusFilter !== "overdue" &&
      task.status !== statusFilter
    ) {
      return false;
    }

    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      const ownerName =
        employees.find((e) => e.id === task.assignedTo)?.name || "";
      const hay = `${task.title} ${task.description || ""} ${ownerName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  const myId = String(me?.id || me?._id || "");
  const relevantTeamTasks = groupProjects.flatMap((project) =>
    (project.teamTasks || [])
      .filter((task) => {
        if (role === "manager") return true;
        const assignees = Array.isArray(task.assignedTo)
          ? task.assignedTo
          : task.assignedTo
            ? [task.assignedTo]
            : [];
        return assignees.some(
          (person) => String(person?._id || person?.id || person) === myId
        );
      })
      .map((task) => ({
        ...task,
        projectId: project.id || project._id,
        projectName: project.name,
      }))
  );

  const handleTeamTaskStatus = async (projectId, taskId, nextStatus) => {
    setBusyTeamTaskId(String(taskId));
    const result = await updateTeamTaskStatus(projectId, taskId, nextStatus);
    setBusyTeamTaskId("");
    setNotice({
      type: result?.success === false ? "err" : "ok",
      text:
        result?.message ||
        (result?.success === false
          ? "Unable to update team task status."
          : "Team task status updated."),
    });
    window.setTimeout(() => setNotice(null), 4000);
  };

  const handleDrop = (event, status) => {
    event.preventDefault();

    const id = event.dataTransfer.getData("text/plain");

    const task = visibleTasks.find(
      (item) => getTaskId(item) === id
    );

    if (
      role === "manager" &&
      task &&
      canEdit(task) &&
      ["todo", "inprogress", "done"].includes(status)
    ) {
      moveTask(id, status);
    }

    setOver(null);
  };

  return (
    <div className="space-y-5">

      {role === "manager" && <EmployeeApprovals />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="d-muted text-sm">
          {role === "manager"
            ? "Review employee submissions, approve completed work or request changes."
            : "View your assigned tasks, submit completed work and track manager feedback."}
        </p>

        <div className="flex items-center gap-2">
          <div className="flex overflow-hidden rounded-full border border-[#d98aab]">
            <button
              type="button"
              onClick={() => setMode("kanban")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-sm ${
                mode === "kanban"
                  ? "bg-[#b8386d] text-white"
                  : "text-[#f3b7d3]"
              }`}
            >
              <LayoutGrid size={15} />
              Board
            </button>

            <button
              type="button"
              onClick={() => setMode("list")}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-sm ${
                mode === "list"
                  ? "bg-[#b8386d] text-white"
                  : "text-[#f3b7d3]"
              }`}
            >
              <List size={15} />
              List
            </button>
          </div>

          {role === "manager" && (
            <button
              type="button"
              className="d-btn"
              onClick={() => setCreating(true)}
            >
              <Plus size={16} />
              Quick Create
            </button>
          )}
        </div>
      </div>

      {/* FILTER BAR */}
      <div className="d-panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: "all", label: `All (${visibleTasks.length})` },
            ...COLS.map((c) => ({
              key: c.key,
              label: `${c.label} (${visibleTasks.filter((t) => t.status === c.key).length})`,
            })),
            {
              key: "overdue",
              label: `Overdue (${visibleTasks.filter(isOverdue).length})`,
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatusFilter(tab.key);
                if (tab.key === "all") onShowAll?.();
              }}
              className={
                statusFilter === tab.key
                  ? "d-btn !px-3 !py-1 text-xs"
                  : "d-btn-ghost !px-3 !py-1 text-xs"
              }
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search tasks or assignee..."
          className="d-field !w-full sm:!w-64 !py-1.5 text-sm"
        />
      </div>

      {notice && (
        <div
          role={notice.type === "err" ? "alert" : "status"}
          className={`rounded-xl border p-3 text-sm ${
            notice.type === "err"
              ? "border-red-400/30 bg-red-500/10 text-red-300"
              : "border-green-400/30 bg-green-500/10 text-green-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      {filteredTasks.length === 0 && (
        <div className="d-panel p-10 text-center">
          <p className="serif text-2xl font-semibold">
            {visibleTasks.length === 0
              ? relevantTeamTasks.length > 0
                ? "No individual tasks here yet"
                : "No tasks here yet"
              : "No matching tasks"}
          </p>

          <p className="d-muted mt-1 text-sm">
            {visibleTasks.length === 0
              ? role === "manager"
                ? "Click Quick Create to add the first task."
                : relevantTeamTasks.length > 0
                  ? "Your group project tasks are shown below."
                  : "Nothing is assigned to you right now."
              : "Try clearing the filter or search query."}
          </p>
        </div>
      )}

      {filteredTasks.length > 0 && mode === "kanban" && (
        <div className="grid gap-4 xl:grid-cols-3">
          {COLS.map((col) => {
            const items = filteredTasks.filter(
              (task) => task.status === col.key
            );

            return (
              <div
                key={col.key}
                className={`d-col ${over === col.key ? "over" : ""}`}
                onDragOver={(event) => {
                  if (role === "manager") {
                    event.preventDefault();
                    setOver(col.key);
                  }
                }}
                onDragLeave={() => setOver(null)}
                onDrop={(event) => handleDrop(event, col.key)}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="serif text-xl font-semibold">
                    {col.label}
                  </h2>

                  <span className="d-tag">{items.length}</span>
                </div>

                <div className="space-y-3">
                  {items.map((task) => (
                    <TaskCard
                      key={getTaskId(task)}
                      task={task}
                      onTaskAction={handleTaskAction}
                      onEditTask={setEditingTask}
                    />
                  ))}

                  {items.length === 0 && (
                    <p className="d-muted py-8 text-center text-sm">
                      {col.key === "pending_approval"
                        ? "No tasks waiting for approval"
                        : col.key === "revision_requested"
                          ? "No changes requested"
                          : "No tasks here"}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {filteredTasks.length > 0 && mode === "list" && (
        <div className="d-panel overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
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
              {filteredTasks.map((task) => {
                const owner = employees.find(
                  (employee) => employee.id === task.assignedTo
                );

                return (
                  <tr
                    key={getTaskId(task)}
                    className="border-t border-[rgba(243,183,211,.1)]"
                  >
                    <td className="p-4 font-medium">
                      {task.title}
                    </td>

                    <td className="p-4">
                      {owner ? (
                        owner.name
                      ) : (
                        <span className="d-muted">Unassigned</span>
                      )}
                    </td>

                    <td className="p-4">
                      <PriorityBadge priority={task.priority} />
                    </td>

                    <td
                      className={`p-4 ${
                        isOverdue(task)
                          ? "font-semibold text-[#fca5a5]"
                          : ""
                      }`}
                    >
                      {task.dueDate || "-"}
                    </td>

                    <td className="p-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs ${
                          task.status === "pending_approval"
                            ? "bg-amber-500/10 text-amber-300"
                            : task.status === "revision_requested"
                              ? "bg-orange-500/10 text-orange-300"
                              : task.status === "done"
                                ? "bg-green-500/10 text-green-300"
                                : "bg-white/10 text-[#f3b7d3]"
                        }`}
                      >
                        {STATUS_LABEL[task.status] ||
                          COLS.find((column) => column.key === task.status)?.label ||
                          task.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {relevantTeamTasks.length > 0 && (
        <section className="d-panel space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FolderKanban size={20} className="text-[#f3b7d3]" />
              <h2 className="serif text-2xl font-semibold">
                Group Project Tasks
              </h2>
            </div>
            <span className="d-tag">{relevantTeamTasks.length}</span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {relevantTeamTasks.map((task) => {
              const tid = String(task.id || task._id);
              const isBusy = busyTeamTaskId === tid;
              const currentStatus = String(task.status || "todo").toLowerCase();
              const assigneeNames = (
                Array.isArray(task.assignedTo)
                  ? task.assignedTo
                  : task.assignedTo
                    ? [task.assignedTo]
                    : []
              )
                .map((person) => {
                  if (typeof person === "object" && person?.name) {
                    return person.name;
                  }
                  const pid = String(person?._id || person?.id || person || "");
                  return employees.find((e) => e.id === pid)?.name || "";
                })
                .filter(Boolean)
                .join(", ");

              return (
                <div key={`${task.projectId}-${tid}`} className="d-card space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-[#d98aab]">{task.projectName}</p>
                      <h3 className="font-semibold">{task.title}</h3>
                    </div>
                    <span className="d-tag">
                      {TEAM_STATUS_OPTIONS.find((s) => s.value === currentStatus)?.label || currentStatus}
                    </span>
                  </div>

                  {task.description && (
                    <p className="d-muted text-xs">{task.description}</p>
                  )}

                  <div className="d-muted flex flex-wrap gap-3 text-xs">
                    {assigneeNames && <span>Assigned: {assigneeNames}</span>}
                    <span>Priority: {task.priority || "medium"}</span>
                    {task.dueDate && (
                      <span>Due: {String(task.dueDate).slice(0, 10)}</span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 border-t border-[rgba(243,183,211,.12)] pt-2">
                    {TEAM_STATUS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={isBusy || currentStatus === opt.value}
                        onClick={() =>
                          handleTeamTaskStatus(task.projectId, tid, opt.value)
                        }
                        className={
                          currentStatus === opt.value
                            ? "d-btn !px-3 !py-1 text-xs"
                            : "d-btn-ghost !px-3 !py-1 text-xs"
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {creating && (
        <CreateTaskModal
          onClose={() => setCreating(false)}
        />
      )}

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          employees={employees}
          onSave={updateTask}
          onClose={() => setEditingTask(null)}
        />
      )}
    </div>
  );
}
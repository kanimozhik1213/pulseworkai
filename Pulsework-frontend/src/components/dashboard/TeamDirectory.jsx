
import { useEffect, useRef, useState } from "react";

import {
  Plus,
  KeyRound,
  Trash2,
  Eye,
  FileUp,
  Users,
  ExternalLink,
  FileText,
  X,
  Pencil,
} from "lucide-react";

import { useApp } from "./AppContext";
import { Avatar, CapacityMeter, Modal } from "./ui";

import {
  activeCount,
  getAssigneeId,
  STATUS_LABEL,
  relTime,
} from "./data";

const REPORT_ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg,.webp";

const fmtSize = (bytes = 0) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/* ---------- Add employee ---------- */

function AddEmployeeModal({ onClose, onDone }) {
  const { addEmployee } = useApp();

  const [form, setForm] = useState({
    name: "",
    employeeId: "",
    role: "",
    skills: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      const result = await addEmployee(form);

      if (!result.success) {
        setError(result.message || "Unable to create employee.");
        return;
      }

      onDone(`${form.name.trim()} was added successfully.`);
      onClose();
    } catch (error) {
      setError(error.message || "Unable to create employee.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Create Employee" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="d-label">Employee Name *</label>
          <input
            required
            className="d-field"
            placeholder="Enter employee name"
            value={form.name}
            onChange={set("name")}
          />
        </div>

        <div>
          <label className="d-label">Employee ID *</label>
          <input
            required
            className="d-field"
            placeholder="Example: EMP001"
            value={form.employeeId}
            onChange={set("employeeId")}
          />
        </div>

        <div>
          <label className="d-label">Role / Designation *</label>
          <input
            required
            className="d-field"
            placeholder="Example: Frontend Developer"
            value={form.role}
            onChange={set("role")}
          />
        </div>

        <div>
          <label className="d-label">Skills (comma separated)</label>
          <input
            className="d-field"
            placeholder="React, UI/UX, Python"
            value={form.skills}
            onChange={set("skills")}
          />
        </div>

        <div>
          <label className="d-label">
            Employee Password * (min 6 characters)
          </label>
          <input
            required
            minLength={6}
            type="password"
            className="d-field"
            placeholder="Create employee password"
            value={form.password}
            onChange={set("password")}
          />
        </div>

        {error && (
          <p className="ml-2 text-sm text-[#ff9bb8]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            className="d-btn-ghost"
            onClick={onClose}
          >
            Cancel
          </button>

          <button type="submit" className="d-btn" disabled={busy}>
            {busy ? "Saving..." : "Create Employee"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- EDIT EMPLOYEE ---------- */

function EditEmployeeModal({ employee, onClose, onDone }) {
  const { updateEmployee } = useApp();

  const [form, setForm] = useState({
    name: employee.name || "",
    employeeId: employee.employeeId || "",
    role: employee.role || "",
    skills: Array.isArray(employee.skills)
      ? employee.skills.join(", ")
      : "",
  });

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => {
    setForm((previous) => ({
      ...previous,
      [key]: e.target.value,
    }));
  };

  const submit = async (e) => {
    e.preventDefault();

    setError("");
    setBusy(true);

    try {
      const updatedData = {
        ...form,
        name: form.name.trim(),
        employeeId: form.employeeId.trim(),
        role: form.role.trim(),
        skills: form.skills
          .split(",")
          .map((skill) => skill.trim())
          .filter(Boolean),
      };

      const result = await updateEmployee(
        employee.id,
        updatedData
      );

      if (!result.success) {
        setError(result.message || "Unable to update employee.");
        return;
      }

      onDone(`${updatedData.name} was updated successfully.`);
      onClose();
    } catch (error) {
      setError(error.message || "Unable to update employee.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Edit Employee Details" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">

        <div>
          <label className="d-label">Employee Name *</label>
          <input
            required
            className="d-field"
            placeholder="Enter employee name"
            value={form.name}
            onChange={set("name")}
          />
        </div>

        <div>
          <label className="d-label">Employee ID *</label>
          <input
            required
            className="d-field"
            placeholder="Enter employee ID"
            value={form.employeeId}
            onChange={set("employeeId")}
          />
        </div>

        <div>
          <label className="d-label">Role / Designation *</label>
          <input
            required
            className="d-field"
            placeholder="Enter employee role"
            value={form.role}
            onChange={set("role")}
          />
        </div>

        <div>
          <label className="d-label">Skills (comma separated)</label>
          <input
            className="d-field"
            placeholder="React, Python, Networking"
            value={form.skills}
            onChange={set("skills")}
          />
        </div>

        {error && (
          <p className="ml-2 text-sm text-[#ff9bb8]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            className="d-btn-ghost"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="d-btn"
            disabled={busy}
          >
            {busy ? "Updating..." : "Save Changes"}
          </button>
        </div>

      </form>
    </Modal>
  );
}

/* ---------- Change password ---------- */

function ChangePasswordModal({ employee, onClose, onDone }) {
  const { changePassword } = useApp();

  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();

    setError("");
    setBusy(true);

    try {
      const result = await changePassword(employee.id, password);

      if (!result.success) {
        setError(result.message);
        return;
      }

      onDone(`Password updated for ${employee.name}.`);
      onClose();
    } catch (error) {
      setError(error.message || "Unable to update password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Change Password" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="d-muted text-sm">
          Set a new password for{" "}
          <span className="font-semibold text-white">
            {employee.name}
          </span>{" "}
          ({employee.employeeId}).
        </p>

        <div>
          <label className="d-label">
            New Password (min 6 characters)
          </label>

          <input
            required
            minLength={6}
            type="password"
            className="d-field"
            placeholder="Enter new password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && (
          <p className="ml-2 text-sm text-[#ff9bb8]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            className="d-btn-ghost"
            onClick={onClose}
          >
            Cancel
          </button>

          <button type="submit" className="d-btn" disabled={busy}>
            {busy ? "Saving..." : "Update Password"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Delete confirm ---------- */

function DeleteModal({ employee, onClose, onDone }) {
  const { deleteEmployee } = useApp();

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setError("");
    setBusy(true);

    try {
      const result = await deleteEmployee(employee.id);

      if (!result.success) {
        setError(result.message);
        return;
      }

      onDone(`${employee.name} was deleted.`);
      onClose();
    } catch (error) {
      setError(error.message || "Unable to delete employee.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Delete Employee" onClose={onClose}>
      <p className="text-sm leading-relaxed">
        Delete{" "}
        <span className="font-semibold text-white">
          {employee.name}
        </span>{" "}
        ({employee.employeeId})?

        Their account, profile picture, reports and assigned tasks
        will be removed. This cannot be undone.
      </p>

      {error && (
        <p className="mt-3 text-sm text-[#ff9bb8]">{error}</p>
      )}

      <div className="mt-5 flex justify-end gap-3">
        <button className="d-btn-ghost" onClick={onClose}>
          Cancel
        </button>

        <button
          className="d-btn !border-[#ef4444] !bg-[#ef4444] hover:!bg-[#dc2626]"
          onClick={confirm}
          disabled={busy}
        >
          {busy ? "Deleting..." : "Delete"}
        </button>
      </div>
    </Modal>
  );
}

/* ---------- View employee + reports ---------- */

function ViewEmployeeModal({
  employee,
  tasks,
  refreshKey,
  uploading,
  onReport,
  onClose,
}) {
  const { getEmployeeReports, deleteReport } = useApp();

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);

    const result = await getEmployeeReports(employee.employeeId);

    if (result.success) {
      setReports(result.files);
      setError("");
    } else {
      setError(result.message);
    }

    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee.employeeId, refreshKey]);

  const removeReport = async (file) => {
    const result = await deleteReport(file._id);

    if (result.success) {
      load();
    } else {
      setError(result.message);
    }
  };

  const mine = tasks.filter(
    (t) => getAssigneeId(t) === employee.id
  );

  const n = activeCount(tasks, employee.id);

  return (
    <Modal title="Employee Details" onClose={onClose} wide>
      <div className="flex items-center gap-4">
        <Avatar
          name={employee.name}
          size={64}
          imageUrl={employee.profileImage?.url || ""}
        />

        <div className="min-w-0">
          <h3 className="serif truncate text-3xl font-semibold leading-tight">
            {employee.name}
          </h3>

          <p className="text-sm tracking-wider text-[#d98aab]">
            {employee.employeeId}
          </p>

          <p className="d-muted text-sm">{employee.role}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {employee.skills?.length ? (
          employee.skills.map((s) => (
            <span key={s} className="d-tag">{s}</span>
          ))
        ) : (
          <span className="d-muted text-xs">No skills added</span>
        )}
      </div>

      <div className="mt-5">
        <p className="d-muted mb-2 text-sm">
          Active tasks:{" "}
          <span className="font-semibold text-white">{n}</span>
          {" · "}
          Total assigned:{" "}
          <span className="font-semibold text-white">
            {mine.length}
          </span>
        </p>

        <CapacityMeter active={n} />

        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(STATUS_LABEL).map(([key, label]) => (
            <span key={key} className="d-tag">
              {label}: {mine.filter((t) => t.status === key).length}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h4 className="serif text-2xl font-semibold">Reports</h4>

          <button
            className="d-btn-ghost"
            onClick={() => onReport(employee)}
            disabled={uploading}
          >
            <FileUp size={15} />
            {uploading ? "Uploading..." : "Upload Report"}
          </button>
        </div>

        {error && (
          <p className="mb-2 text-sm text-[#ff9bb8]">{error}</p>
        )}

        {loading ? (
          <p className="d-muted text-sm">Loading reports...</p>
        ) : reports.length === 0 ? (
          <p className="d-muted rounded-xl border border-dashed border-[rgba(243,183,211,.25)] p-4 text-center text-sm">
            No reports uploaded yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {reports.map((f) => (
              <li
                key={f._id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[rgba(243,183,211,.14)] bg-[rgba(34,13,28,.7)] p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <FileText
                    size={20}
                    className="shrink-0 text-[#d98aab]"
                  />

                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {f.originalName}
                    </p>

                    <p className="d-muted text-xs">
                      {fmtSize(f.size)} · {relTime(f.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full p-2 text-[#c9a5b6] hover:bg-white/10 hover:text-white"
                    title="Open report"
                  >
                    <ExternalLink size={16} />
                  </a>

                  <button
                    className="rounded-full p-2 text-[#c9a5b6] hover:bg-white/10 hover:text-[#fca5a5]"
                    title="Delete report"
                    onClick={() => removeReport(f)}
                  >
                    <X size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-5 flex justify-end">
        <button className="d-btn-ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}

/* ---------- Main Team Directory ---------- */

export default function TeamDirectory() {
  const {
    employees,
    tasks,
    employeesError,
    uploadEmployeeReport,
  } = useApp();

  const [adding, setAdding] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [pwTarget, setPwTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [viewId, setViewId] = useState(null);

  const [notice, setNotice] = useState(null);
  const [uploadingFor, setUploadingFor] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const fileRef = useRef(null);
  const targetRef = useRef(null);

  const showOk = (text) =>
    setNotice({ type: "ok", text });

  // Report upload
  const pickReport = (employee) => {
    targetRef.current = employee;
    fileRef.current?.click();
  };

  const onReportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";

    const employee = targetRef.current;

    if (!file || !employee) return;

    setNotice(null);
    setUploadingFor(employee.id);

    try {
      const result = await uploadEmployeeReport(
        employee.employeeId,
        file
      );

      if (result.success) {
        showOk(
          `Report "${file.name}" uploaded for ${employee.name}.`
        );

        setRefreshKey((k) => k + 1);
      } else {
        setNotice({
          type: "err",
          text: result.message,
        });
      }
    } catch (error) {
      setNotice({
        type: "err",
        text: error.message || "Report upload failed.",
      });
    } finally {
      setUploadingFor(null);
      targetRef.current = null;
    }
  };

  const viewEmployee =
    employees.find((e) => e.id === viewId) || null;

  return (
    <div className="space-y-5">
      <input
        ref={fileRef}
        type="file"
        accept={REPORT_ACCEPT}
        hidden
        onChange={onReportFile}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="d-muted text-sm">
          Create employee accounts, edit details, set passwords,
          upload reports and manage your team.
        </p>

        <button
          className="d-btn"
          onClick={() => {
            setNotice(null);
            setAdding(true);
          }}
        >
          <Plus size={16} />
          Add Employee
        </button>
      </div>

      {employeesError && (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm text-yellow-200">
          {employeesError}
        </div>
      )}

      {notice && (
        <div
          className={`rounded-xl border p-3 text-sm ${
            notice.type === "ok"
              ? "border-green-500/30 bg-green-500/10 text-green-300"
              : "border-red-500/30 bg-red-500/10 text-red-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      {employees.length === 0 ? (
        <div className="d-panel p-12 text-center">
          <Users
            size={40}
            className="mx-auto mb-3 text-[#d98aab]"
          />

          <p className="serif text-2xl font-semibold">
            No employees yet
          </p>

          <p className="d-muted mx-auto mt-1 max-w-md text-sm">
            Your team is empty. Create the first employee to start
            assigning tasks.
          </p>

          <button
            className="d-btn mt-5"
            onClick={() => setAdding(true)}
          >
            <Plus size={16} />
            Create First Employee
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {employees.map((e) => {
            const n = activeCount(tasks, e.id);
            const uploading = uploadingFor === e.id;

            return (
              <div key={e.id} className="d-panel p-5">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={e.name}
                    size={48}
                    imageUrl={e.profileImage?.url || ""}
                  />

                  <div className="min-w-0 flex-1">
                    <h3 className="serif truncate text-2xl font-semibold leading-tight">
                      {e.name}
                    </h3>

                    <p className="text-sm text-[#d98aab]">
                      {e.employeeId}
                    </p>
                  </div>
                </div>

                <p className="d-muted mt-3 text-sm">{e.role}</p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {e.skills?.map((s) => (
                    <span key={s} className="d-tag">{s}</span>
                  ))}

                  {(!e.skills || e.skills.length === 0) && (
                    <span className="d-muted text-xs">
                      No skills added
                    </span>
                  )}
                </div>

                <div className="mt-4">
                  <p className="d-muted mb-2 text-sm">
                    Current tasks:{" "}
                    <span className="font-semibold text-white">
                      {n}
                    </span>
                  </p>

                  <CapacityMeter active={n} />
                </div>

                {/* MANAGER ACTION BUTTONS */}

                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[rgba(243,183,211,.12)] pt-4">

                  <button
                    className="d-btn-ghost !py-1.5 text-sm"
                    onClick={() => {
                      setNotice(null);
                      setViewId(e.id);
                    }}
                  >
                    <Eye size={15} />
                    View
                  </button>

                  <button
                    className="d-btn-ghost !py-1.5 text-sm"
                    onClick={() => pickReport(e)}
                    disabled={uploading}
                  >
                    <FileUp size={15} />
                    {uploading ? "Uploading..." : "Report"}
                  </button>

                  {/* NEW EDIT BUTTON */}

                  <button
                    className="d-btn-ghost !py-1.5 text-sm !border-[#d98aab]/50 !text-[#f0cde0]"
                    onClick={() => {
                      setNotice(null);
                      setEditTarget(e);
                    }}
                  >
                    <Pencil size={15} />
                    Edit
                  </button>

                  <button
                    className="d-btn-ghost !py-1.5 text-sm"
                    onClick={() => {
                      setNotice(null);
                      setPwTarget(e);
                    }}
                  >
                    <KeyRound size={15} />
                    Password
                  </button>

                  <button
                    className="d-btn-ghost !border-[#ef4444]/60 !py-1.5 text-sm !text-[#fca5a5]"
                    onClick={() => {
                      setNotice(null);
                      setDeleteTarget(e);
                    }}
                  >
                    <Trash2 size={15} />
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ADD EMPLOYEE */}

      {adding && (
        <AddEmployeeModal
          onClose={() => setAdding(false)}
          onDone={showOk}
        />
      )}

      {/* EDIT EMPLOYEE */}

      {editTarget && (
        <EditEmployeeModal
          employee={editTarget}
          onClose={() => setEditTarget(null)}
          onDone={showOk}
        />
      )}

      {/* CHANGE PASSWORD */}

      {pwTarget && (
        <ChangePasswordModal
          employee={pwTarget}
          onClose={() => setPwTarget(null)}
          onDone={showOk}
        />
      )}

      {/* DELETE EMPLOYEE */}

      {deleteTarget && (
        <DeleteModal
          employee={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDone={(text) => {
            showOk(text);

            if (viewId === deleteTarget.id) {
              setViewId(null);
            }
          }}
        />
      )}

      {/* VIEW EMPLOYEE */}

      {viewEmployee && (
        <ViewEmployeeModal
          employee={viewEmployee}
          tasks={tasks}
          refreshKey={refreshKey}
          uploading={uploadingFor === viewEmployee.id}
          onReport={pickReport}
          onClose={() => setViewId(null)}
        />
      )}
    </div>
  );
}

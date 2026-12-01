import { useState } from "react";
import { Plus, KeyRound, Users } from "lucide-react";
import { useApp } from "./AppContext";
import { Avatar, CapacityMeter, Modal } from "./ui";
import { activeCount, getAssigneeId, STATUS_LABEL } from "./data";

function AddEmployeeModal({ onClose, onDone }) {
  const { addEmployee } = useApp();
  const [form, setForm] = useState({ name: "", employeeId: "", role: "", skills: "", password: "" });
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    const result = addEmployee(form);
    if (!result.success) {
      setError(result.message);
      return;
    }
    onDone(`${form.name.trim()} was added successfully.`);
    onClose();
  };

  return (
    <Modal title="Create Employee" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="d-label">Employee Name *</label>
          <input className="d-field" placeholder="Enter employee name" value={form.name} onChange={set("name")} />
        </div>
        <div>
          <label className="d-label">Employee ID *</label>
          <input className="d-field" placeholder="Example: EMP001" value={form.employeeId} onChange={set("employeeId")} />
        </div>
        <div>
          <label className="d-label">Role / Designation *</label>
          <input className="d-field" placeholder="Example: Frontend Developer" value={form.role} onChange={set("role")} />
        </div>
        <div>
          <label className="d-label">Skills (comma separated)</label>
          <input className="d-field" placeholder="React, UI/UX, Python" value={form.skills} onChange={set("skills")} />
        </div>
        <div>
          <label className="d-label">Employee Password * (min 6 characters)</label>
          <input className="d-field" placeholder="Create employee password" value={form.password} onChange={set("password")} />
        </div>

        {error && <p className="ml-2 text-sm text-[#ff9bb8]">{error}</p>}

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" className="d-btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="d-btn">Create Employee</button>
        </div>
      </form>
    </Modal>
  );
}

function ChangePasswordModal({ employee, onClose, onDone }) {
  const { changePassword } = useApp();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const submit = (e) => {
    e.preventDefault();
    const result = changePassword(employee.id, password);
    if (!result.success) {
      setError(result.message);
      return;
    }
    onDone(`Password updated for ${employee.name}.`);
    onClose();
  };

  return (
    <Modal title="Change Password" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="d-muted text-sm">
          Set a new password for <span className="font-semibold text-white">{employee.name}</span> ({employee.employeeId}).
        </p>
        <div>
          <label className="d-label">New Password (min 6 characters)</label>
          <input className="d-field" placeholder="Enter new password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="ml-2 text-sm text-[#ff9bb8]">{error}</p>}
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" className="d-btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="d-btn">Update Password</button>
        </div>
      </form>
    </Modal>
  );
}

export default function TeamDirectory() {
  const { employees, tasks } = useApp();
  const [adding, setAdding] = useState(false);
  const [pwTarget, setPwTarget] = useState(null);
  const [notice, setNotice] = useState("");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="d-muted text-sm">
          Create employee accounts, set their passwords and see their tasks. Green = Available, Yellow = Busy, Red = Overloaded.
        </p>
        <button className="d-btn" onClick={() => { setNotice(""); setAdding(true); }}>
          <Plus size={16} /> Add Employee
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-300">
          {notice}
        </div>
      )}

      {employees.length === 0 ? (
        <div className="d-panel p-12 text-center">
          <Users size={40} className="mx-auto mb-3 text-[#d98aab]" />
          <p className="serif text-2xl font-semibold">No employees yet</p>
          <p className="d-muted mx-auto mt-1 max-w-md text-sm">
            Your team is empty. Create the first employee to start assigning tasks.
          </p>
          <button className="d-btn mt-5" onClick={() => setAdding(true)}>
            <Plus size={16} /> Create First Employee
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {employees.map((e) => {
            const mine = tasks.filter((t) => getAssigneeId(t) === e.id);
            const n = activeCount(tasks, e.id);
            return (
              <div key={e.id} className="d-panel p-5">
                <div className="flex items-center gap-3">
                  <Avatar name={e.name} size={46} />
                  <div className="min-w-0 flex-1">
                    <h3 className="serif truncate text-2xl font-semibold leading-tight">{e.name}</h3>
                    <p className="text-sm text-[#d98aab]">{e.employeeId}</p>
                  </div>
                  <button
                    className="rounded-full p-2 text-[#c9a5b6] hover:bg-white/10 hover:text-white"
                    title="Change password"
                    onClick={() => { setNotice(""); setPwTarget(e); }}
                  >
                    <KeyRound size={17} />
                  </button>
                </div>

                <p className="d-muted mt-3 text-sm">{e.role}</p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {e.skills?.map((s) => <span key={s} className="d-tag">{s}</span>)}
                  {(!e.skills || e.skills.length === 0) && <span className="d-muted text-xs">No skills added</span>}
                </div>

                <div className="mt-4">
                  <p className="d-muted mb-2 text-sm">
                    Current tasks: <span className="font-semibold text-white">{n}</span>
                  </p>
                  <CapacityMeter active={n} />
                </div>

                {mine.length > 0 && (
                  <ul className="mt-4 space-y-1.5 border-t border-[rgba(243,183,211,.12)] pt-3">
                    {mine.slice(0, 4).map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate">{t.title}</span>
                        <span className="d-tag shrink-0">{STATUS_LABEL[t.status]}</span>
                      </li>
                    ))}
                    {mine.length > 4 && <li className="d-muted text-xs">+{mine.length - 4} more</li>}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {adding && <AddEmployeeModal onClose={() => setAdding(false)} onDone={setNotice} />}
      {pwTarget && (
        <ChangePasswordModal employee={pwTarget} onClose={() => setPwTarget(null)} onDone={setNotice} />
      )}
    </div>
  );
}
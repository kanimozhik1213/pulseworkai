
import { useCallback, useEffect, useState } from "react";
import { Check, UserCheck, X } from "lucide-react";
import api from "../../config/api";
import { useApp } from "./AppContext";
import { Avatar } from "./ui";
import { relTime } from "./data";

export default function PendingApprovals() {
  const { role, reloadEmployees } = useApp();

  const [pending, setPending] = useState([]);
  const [busyId, setBusyId] = useState("");
  const [flash, setFlash] = useState(null);

  const manager = role === "manager";

  const load = useCallback(async () => {
    if (!manager) return;

    try {
      const response = await api.get("/employees/pending");
      setPending(response.data.employees || []);
    } catch {
      /* Ignore temporary loading errors. */
    }
  }, [manager]);

  useEffect(() => {
    const initialLoad = setTimeout(() => {
      void load();
    }, 0);

    const id = setInterval(() => {
      if (!document.hidden) {
        void load();
      }
    }, 10000);

    return () => {
      clearTimeout(initialLoad);
      clearInterval(id);
    };
  }, [load]);

  useEffect(() => {
    if (!flash) return undefined;

    const id = setTimeout(() => setFlash(null), 4000);
    return () => clearTimeout(id);
  }, [flash]);

  if (!manager || (pending.length === 0 && !flash)) return null;

  const decide = async (employee, action) => {
    const id = employee._id || employee.id;

    setBusyId(id);

    try {
      const response = await api.patch(`/employees/${id}/${action}`);

      setPending((list) =>
        list.filter((e) => (e._id || e.id) !== id)
      );

      setFlash({
        type: "ok",
        text: response.data.message,
      });

      if (action === "approve") {
        reloadEmployees();
      }
    } catch (error) {
      setFlash({
        type: "err",
        text: error.response?.data?.message || "Action failed.",
      });
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="d-panel p-6">
      <div className="flex items-center gap-2">
        <UserCheck size={20} color="#ff4d9d" />
        <h3 className="serif text-2xl font-semibold">
          Pending approvals
          {pending.length > 0 && (
            <span className="d-tag ml-2 align-middle">
              {pending.length}
            </span>
          )}
        </h3>
      </div>

      {flash && (
        <p
          className={`mt-3 text-sm ${
            flash.type === "ok" ? "text-green-300" : "text-red-300"
          }`}
        >
          {flash.text}
        </p>
      )}

      <ul className="mt-4 space-y-3">
        {pending.map((employee) => {
          const id = employee._id || employee.id;

          return (
            <li
              key={id}
              className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/5 p-3"
            >
              <Avatar name={employee.name} size={38} imageUrl="" />

              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {employee.name}{" "}
                  <span className="d-muted font-normal">
                    ({employee.employeeId})
                  </span>
                </p>

                <p className="d-muted text-xs">
                  {employee.role}
                  {employee.skills?.length > 0 &&
                    ` · ${employee.skills.join(", ")}`}
                  {employee.createdAt &&
                    ` · ${relTime(employee.createdAt)}`}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  className="d-btn !px-4 !py-1.5 text-sm"
                  disabled={busyId === id}
                  onClick={() => decide(employee, "approve")}
                >
                  <Check size={15} /> Approve
                </button>

                <button
                  className="d-btn-ghost !px-4 !py-1.5 text-sm"
                  disabled={busyId === id}
                  onClick={() => decide(employee, "reject")}
                >
                  <X size={15} /> Reject
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

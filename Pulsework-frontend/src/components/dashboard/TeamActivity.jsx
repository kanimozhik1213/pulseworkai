
import { useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import api from "../../config/api";

export default function TeamActivity({ groupId }) {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Refresh team activity manually.
  const loadActivity = async () => {
    if (!groupId) return;

    try {
      setLoading(true);
      setError("");

      const response = await api.get(
        `/task-groups/${groupId}/activities`
      );

      setActivities(response.data.activities || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load team activity."
      );
    } finally {
      setLoading(false);
    }
  };

  // Load activity when the group changes.
  useEffect(() => {
    if (!groupId) return;

    let cancelled = false;

    api
      .get(`/task-groups/${groupId}/activities`)
      .then((response) => {
        if (!cancelled) {
          setActivities(
            response.data.activities || []
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              "Unable to load team activity."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [groupId]);

  return (
    <section className="d-panel p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="text-pink-300" />

          <h2 className="serif text-2xl font-semibold">
            Team Activity
          </h2>
        </div>

        <button
          type="button"
          className="d-btn-ghost"
          onClick={loadActivity}
          disabled={loading}
        >
          <RefreshCw
            size={15}
            className={loading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {loading ? (
        <p className="d-muted mt-5">
          Loading activity...
        </p>
      ) : error ? (
        <p className="mt-5 text-sm text-red-300">
          {error}
        </p>
      ) : activities.length === 0 ? (
        <p className="d-muted mt-5">
          No team activity available yet.
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          {activities.map((item, index) => (
            <div
              key={item._id || item.id || index}
              className="rounded-xl border border-white/10 p-4"
            >
              <p className="font-semibold">
                {item.employee?.name ||
                  item.employeeName ||
                  "Team member"}
              </p>

              <p className="d-muted mt-1 text-sm">
                {item.message}
              </p>

              <p className="d-muted mt-2 text-xs">
                {item.createdAt
                  ? new Date(
                      item.createdAt
                    ).toLocaleString()
                  : ""}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

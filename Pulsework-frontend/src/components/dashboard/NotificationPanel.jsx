
import { useEffect, useState } from "react";
import { Bell, RefreshCw } from "lucide-react";
import api from "../../config/api";

export default function NotificationPanel() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Load notifications when Refresh is clicked.
  const loadNotifications = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/notifications");

      setNotifications(response.data.notifications || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load notifications."
      );
    } finally {
      setLoading(false);
    }
  };

  // Mark notification as read.
  const markAsRead = async (notification) => {
    const id = notification._id || notification.id;

    try {
      await api.patch(`/notifications/${id}/read`);

      setNotifications((previous) =>
        previous.map((item) =>
          String(item._id || item.id) === String(id)
            ? { ...item, isRead: true }
            : item
        )
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update notification."
      );
    }
  };

  // Initial notification loading.
  // State updates happen after the API promise resolves.
  useEffect(() => {
    let cancelled = false;

    api
      .get("/notifications")
      .then((response) => {
        if (!cancelled) {
          setNotifications(
            response.data.notifications || []
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              "Unable to load notifications."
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
  }, []);

  const unreadCount = notifications.filter(
    (item) => !item.isRead
  ).length;

  return (
    <aside className="d-panel h-full p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="text-pink-300" />

          <h2 className="font-semibold">
            Notifications
          </h2>
        </div>

        <span className="rounded-full bg-pink-500/20 px-2 py-1 text-xs">
          {unreadCount}
        </span>
      </div>

      <button
        type="button"
        onClick={loadNotifications}
        disabled={loading}
        className="d-btn-ghost mt-3 w-full"
      >
        <RefreshCw
          size={14}
          className={loading ? "animate-spin" : ""}
        />
        Refresh
      </button>

      {loading ? (
        <p className="d-muted mt-4 text-sm">
          Loading notifications...
        </p>
      ) : error ? (
        <p className="mt-4 text-sm text-red-300">
          {error}
        </p>
      ) : notifications.length === 0 ? (
        <p className="d-muted mt-4 text-sm">
          No notifications yet.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {notifications.map((item) => (
            <button
              key={item._id || item.id}
              type="button"
              onClick={() => markAsRead(item)}
              className={`w-full rounded-xl border p-3 text-left ${
                item.isRead
                  ? "border-white/10 bg-black/10"
                  : "border-pink-400/40 bg-pink-500/10"
              }`}
            >
              <p className="text-sm font-semibold">
                {item.title || "Notification"}
              </p>

              <p className="d-muted mt-1 text-xs">
                {item.message}
              </p>

              <p className="d-muted mt-2 text-xs">
                {item.createdAt
                  ? new Date(
                      item.createdAt
                    ).toLocaleString()
                  : ""}
              </p>
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}

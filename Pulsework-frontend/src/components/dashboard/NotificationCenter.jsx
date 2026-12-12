
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Bell, CheckCheck, Trash2, X } from "lucide-react";
import api from "../../config/api";
import { useApp } from "./AppContext";
import { relTime } from "./data";

const DOT = {
  task_done: "#22c55e",
  task_approved: "#22c55e",
  task_completed: "#22c55e",
  task_status: "#a855f7",
  task_assigned: "#ff4d9d",
  task_updated: "#c4b5fd",
  task_open: "#f3b7d3",
  task_claimed: "#c4b5fd",
  task_submitted: "#60a5fa",
  task_revision: "#fbbf24",
  task_deleted: "#ef4444",
  employee_registered: "#fbbf24",
  employee_approved: "#22c55e",
  employee_rejected: "#ef4444",
  project_assigned: "#ff4d9d",
  project_task: "#ff4d9d",
  project_milestone: "#a855f7",
  project_status: "#60a5fa",
  project_removed: "#ef4444",
};

export default function NotificationCenter({ onOpenBoard }) {
  const { role, me, socket } = useApp();

  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [panelPosition, setPanelPosition] = useState({
    top: 0,
    left: 0,
  });

  const boxRef = useRef(null);
  const buttonRef = useRef(null);
  const toasted = useRef(new Set());
  const known = useRef(null);
  const timers = useRef({});

  const unread = useMemo(
    () => items.filter((n) => !n.isRead).length,
    [items]
  );

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current[id]);
    delete timers.current[id];

    setToasts((prev) => prev.filter((t) => t._id !== id));
  }, []);

  const showToast = useCallback(
    (notification) => {
      if (toasted.current.has(notification._id)) return;

      toasted.current.add(notification._id);

      setToasts((prev) =>
        [
          ...prev.filter((t) => t._id !== notification._id),
          notification,
        ].slice(-4)
      );

      timers.current[notification._id] = setTimeout(
        () => dismiss(notification._id),
        7000
      );
    },
    [dismiss]
  );

  const load = useCallback(async () => {
    try {
      const response = await api.get("/notifications");
      const list = response.data.notifications || [];

      if (known.current === null) {
        known.current = new Set(list.map((n) => n._id));
      } else {
        list.forEach((notification) => {
          if (!known.current.has(notification._id)) {
            known.current.add(notification._id);

            if (!notification.isRead) {
              showToast(notification);
            }
          }
        });
      }

      setItems(
        [...list]
          .sort(
            (a, b) =>
              new Date(b.createdAt) - new Date(a.createdAt)
          )
          .slice(0, 50)
      );
    } catch {
      // Ignore temporary notification loading errors.
    }
  }, [showToast]);

  // Load notifications and listen for new notifications.
  useEffect(() => {
    if (!role) return undefined;

    const initialLoad = setTimeout(() => {
      load();
    }, 0);

    const pollMs = socket?.connected ? 30000 : 12000;
    const poll = setInterval(() => {
      if (!document.hidden) {
        load();
      }
    }, pollMs);

    const onVisibilityChange = () => {
      if (!document.hidden) {
        load();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    const onNew = (notification) => {
      known.current?.add(notification._id);

      setItems((prev) =>
        prev.some((n) => n._id === notification._id)
          ? prev
          : [notification, ...prev].slice(0, 50)
      );

      showToast(notification);
    };

    if (socket) {
      socket.on("notification:new", onNew);
      socket.on("connect", load);
    }

    return () => {
      clearTimeout(initialLoad);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisibilityChange);

      if (socket) {
        socket.off("notification:new", onNew);
        socket.off("connect", load);
      }
    };
  }, [role, me?.id, socket, load, showToast]);

  // Position the dropdown inside the visible screen.
  const updatePanelPosition = useCallback(() => {
    if (!buttonRef.current) return;

    const rect = buttonRef.current.getBoundingClientRect();

    const panelWidth = Math.min(352, window.innerWidth - 24);
    const margin = 12;

    let left = rect.right - panelWidth;

    // If there is not enough room on the right,
    // position the panel towards the right side.
    left = Math.max(
      margin,
      Math.min(left, window.innerWidth - panelWidth - margin)
    );

    setPanelPosition({
      top: rect.bottom + 10,
      left,
    });
  }, []);

  useEffect(() => {
    if (!open) return;

    updatePanelPosition();

    window.addEventListener("resize", updatePanelPosition);
    window.addEventListener("scroll", updatePanelPosition, true);

    return () => {
      window.removeEventListener("resize", updatePanelPosition);
      window.removeEventListener("scroll", updatePanelPosition, true);
    };
  }, [open, updatePanelPosition]);

  // Close dropdown when clicking outside.
  useEffect(() => {
    const close = (event) => {
      if (
        boxRef.current &&
        !boxRef.current.contains(event.target) &&
        !event.target.closest("[data-notification-panel]")
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", close);

    return () => {
      document.removeEventListener("mousedown", close);
    };
  }, []);

  // Clear toast timers when component is removed.
  useEffect(() => {
    return () => {
      Object.values(timers.current).forEach(clearTimeout);
      timers.current = {};
    };
  }, []);

  const markRead = async (notification) => {
    if (notification.isRead) return;

    setItems((prev) =>
      prev.map((n) =>
        n._id === notification._id
          ? { ...n, isRead: true }
          : n
      )
    );

    try {
      await api.patch(
        `/notifications/${notification._id}/read`
      );
    } catch {
      // Ignore temporary API errors.
    }
  };

  const markAll = async () => {
    setItems((prev) =>
      prev.map((n) => ({ ...n, isRead: true }))
    );

    try {
      await api.patch("/notifications/read-all");
    } catch {
      // Ignore temporary API errors.
    }
  };

  const clearAll = async () => {
    setItems([]);

    try {
      await api.delete("/notifications");
    } catch {
      // Ignore temporary API errors.
    }
  };

  if (!role) return null;

  return (
    <>
      <div className="relative" ref={boxRef}>
        <button
          ref={buttonRef}
          type="button"
          className="d-btn-ghost relative !px-3"
          onClick={() => {
            if (!open) {
              updatePanelPosition();
            }
            setOpen((value) => !value);
          }}
          aria-label="Notifications"
        >
          <Bell size={17} />

          {unread > 0 && (
            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#ff4d9d] px-1 text-[0.65rem] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </div>

      {open &&
        createPortal(
          <div
            data-notification-panel
            className="d-panel"
            style={{
              position: "fixed",
              top: panelPosition.top,
              left: panelPosition.left,
              width: "min(22rem, calc(100vw - 24px))",
              maxHeight: "min(75vh, 600px)",
              overflow: "hidden",
              zIndex: 10000,
              background: "rgba(18,6,15,.97)",
              color: "#fbeaf2",
              boxSizing: "border-box",
            }}
          >
            <div className="flex items-center justify-between border-b border-[rgba(243,183,211,.14)] px-4 py-3">
              <h3 className="serif text-xl font-semibold">
                Notifications
              </h3>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="rounded-full p-2 text-[#c9a5b6] hover:bg-white/10 hover:text-white"
                  title="Mark all as read"
                  onClick={markAll}
                >
                  <CheckCheck size={16} />
                </button>

                <button
                  type="button"
                  className="rounded-full p-2 text-[#c9a5b6] hover:bg-white/10 hover:text-[#fca5a5]"
                  title="Clear all"
                  onClick={clearAll}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <p className="d-muted px-4 py-10 text-center text-sm">
                No notifications yet.
              </p>
            ) : (
              <ul className="max-h-96 overflow-y-auto">
                {items.map((notification) => (
                  <li key={notification._id}>
                    <button
                      type="button"
                      onClick={() => markRead(notification)}
                      className={`flex w-full items-start gap-3 border-b border-[rgba(243,183,211,.08)] px-4 py-3 text-left transition hover:bg-white/5 ${
                        notification.isRead ? "opacity-60" : ""
                      }`}
                    >
                      <span
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          background:
                            DOT[notification.type] || "#ff4d9d",
                        }}
                      />

                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold break-words">
                          {notification.title}
                        </span>

                        <span className="d-muted block text-sm leading-snug break-words">
                          {notification.message}
                        </span>

                        <span className="d-muted mt-0.5 block text-xs">
                          {relTime(notification.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>,
          document.body
        )}

      {createPortal(
        <>
          <style>{`
            @keyframes pw-toast {
              from {
                opacity: 0;
                transform: translateX(20px);
              }
              to {
                opacity: 1;
                transform: none;
              }
            }
          `}</style>

          <div
            style={{
              position: "fixed",
              top: 84,
              right: 12,
              zIndex: 9999,
              display: "flex",
              flexDirection: "column",
              gap: 12,
              width: "min(22rem, calc(100vw - 24px))",
              maxHeight: "calc(100vh - 100px)",
              overflowY: "auto",
              pointerEvents: "none",
              fontFamily: "'Jost', system-ui, sans-serif",
              color: "#fbeaf2",
              boxSizing: "border-box",
            }}
          >
            {toasts.map((notification) => (
              <div
                key={notification._id}
                className="d-panel"
                style={{
                  pointerEvents: "auto",
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 12,
                  padding: 16,
                  width: "100%",
                  boxSizing: "border-box",
                  background: "rgba(18,6,15,.97)",
                  border: `1px solid ${
                    DOT[notification.type] || "#ff4d9d"
                  }`,
                  color: "#fbeaf2",
                  animation: "pw-toast .3s ease-out",
                }}
              >
                <span
                  className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    background:
                      DOT[notification.type] || "#ff4d9d",
                  }}
                />

                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  style={{
                    color: "inherit",
                    overflowWrap: "anywhere",
                  }}
                  onClick={() => {
                    dismiss(notification._id);
                    markRead(notification);
                    onOpenBoard?.();
                  }}
                >
                  <span className="block text-sm font-semibold">
                    {notification.title}
                  </span>

                  <span className="d-muted block text-sm leading-snug">
                    {notification.message}
                  </span>
                </button>

                <button
                  type="button"
                  aria-label="Dismiss"
                  className="shrink-0 text-[#c9a5b6] hover:text-white"
                  onClick={() => dismiss(notification._id)}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        </>,
        document.body
      )}
    </>
  );
}

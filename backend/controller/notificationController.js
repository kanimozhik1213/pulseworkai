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
  task_status: "#a855f7",
  task_assigned: "#ff4d9d",
  task_open: "#f3b7d3",
  task_claimed: "#c4b5fd",
  task_submitted: "#60a5fa",
  task_revision: "#fbbf24",
  task_deleted: "#ef4444",
};

export default function NotificationCenter({ onOpenBoard }) {
  const { role, me, socket } = useApp();

  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const boxRef = useRef(null);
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

      setItems((prev) => {
        const map = new Map();

        [...list, ...prev].forEach((notification) => {
          if (!map.has(notification._id)) {
            map.set(notification._id, notification);
          }
        });

        return [...map.values()]
          .sort(
            (a, b) =>
              new Date(b.createdAt) - new Date(a.createdAt)
          )
          .slice(0, 50);
      });
    } catch {
      // Ignore temporary notification loading errors.
    }
  }, [showToast]);

  // Load notifications after the effect has completed.
  // This avoids a synchronous state update inside the effect.
  useEffect(() => {
    if (!role) return undefined;

    const initialLoad = setTimeout(() => {
      load();
    }, 0);

    const poll = setInterval(load, 5000);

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

      if (socket) {
        socket.off("notification:new", onNew);
        socket.off("connect", load);
      }
    };
  }, [role, me?.id, socket, load, showToast]);

  // Close the notification panel when clicking outside.
  useEffect(() => {
    const close = (event) => {
      if (
        boxRef.current &&
        !boxRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", close);

    return () => {
      document.removeEventListener("mousedown", close);
    };
  }, []);

  // Clear toast timers when this component is removed.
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
          type="button"
          className="d-btn-ghost relative !px-3"
          onClick={() => setOpen((value) => !value)}
          aria-label="Notifications"
        >
          <Bell size={17} />

          {unread > 0 && (
            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#ff4d9d] px-1 text-[0.65rem] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>

        {open && (
          <div
            className="d-panel absolute right-0 top-full z-50 mt-2 w-[22rem] max-w-[92vw] overflow-hidden"
            style={{ background: "rgba(18,6,15,.96)" }}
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
                        <span className="block text-sm font-semibold">
                          {notification.title}
                        </span>

                        <span className="d-muted block text-sm leading-snug">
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
          </div>
        )}
      </div>

      {createPortal(
        <div
          style={{
            position: "fixed",
            top: 84,
            right: 16,
            zIndex: 9999,
            display: "flex",
            flexDirection: "column",
            gap: 12,
            width: "22rem",
            maxWidth: "92vw",
            pointerEvents: "none",
            fontFamily: "'Jost', system-ui, sans-serif",
            color: "#fbeaf2",
          }}
        >
          <style>{`
            @keyframes pw-toast {
              from {
                opacity: 0;
                transform: translateX(28px);
              }
              to {
                opacity: 1;
                transform: none;
              }
            }
          `}</style>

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
                style={{ color: "inherit" }}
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
                className="text-[#c9a5b6] hover:text-white"
                onClick={() => dismiss(notification._id)}
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>,
        document.body
      )}
    </>
  );
}
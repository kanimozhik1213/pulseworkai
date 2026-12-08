import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  const known = useRef(null); // null = first load not finished yet
  const timers = useRef({});

  const unread = useMemo(() => items.filter((n) => !n.isRead).length, [items]);

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current[id]);
    delete timers.current[id];
    setToasts((prev) => prev.filter((t) => t._id !== id));
  }, []);

  const showToast = useCallback(
    (n) => {
      if (toasted.current.has(n._id)) return;
      toasted.current.add(n._id);

      setToasts((prev) => [...prev.filter((t) => t._id !== n._id), n].slice(-4));
      timers.current[n._id] = setTimeout(() => dismiss(n._id), 7000);
    },
    [dismiss]
  );

  const load = useCallback(async () => {
    try {
      const response = await api.get("/notifications");
      const list = response.data.notifications || [];

      // first load only fills the bell; after that any new unread one gets a popup
      if (known.current === null) {
        known.current = new Set(list.map((n) => n._id));
      } else {
        list.forEach((n) => {
          if (!known.current.has(n._id)) {
            known.current.add(n._id);
            if (!n.isRead) showToast(n);
          }
        });
      }

      setItems((prev) => {
        const map = new Map();
        [...list, ...prev].forEach((n) => {
          if (!map.has(n._id)) map.set(n._id, n);
        });

        return [...map.values()]
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
          .slice(0, 50);
      });
    } catch {
      /* ignore */
    }
  }, [showToast]);

  // clear everything on logout
  useEffect(() => {
    if (role) return;

    toasted.current = new Set();
    known.current = null;
    Object.values(timers.current).forEach(clearTimeout);
    timers.current = {};
    setItems([]);
    setToasts([]);
  }, [role]);

  // live notifications + polling fallback
  useEffect(() => {
    if (!role) return undefined;

    const onNew = (notification) => {
      known.current?.add(notification._id);

      setItems((prev) =>
        prev.some((n) => n._id === notification._id)
          ? prev
          : [notification, ...prev].slice(0, 50)
      );

      showToast(notification);
    };

    load();
    const poll = setInterval(load, 5000);

    if (socket) {
      socket.on("notification:new", onNew);
      socket.on("connect", load);
    }

    return () => {
      clearInterval(poll);
      if (socket) {
        socket.off("notification:new", onNew);
        socket.off("connect", load);
      }
    };
  }, [role, me?.id, socket, load, showToast]);

  useEffect(() => {
    const close = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };

    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const markRead = async (notification) => {
    if (notification.isRead) return;

    setItems((prev) =>
      prev.map((n) => (n._id === notification._id ? { ...n, isRead: true } : n))
    );

    try {
      await api.patch(`/notifications/${notification._id}/read`);
    } catch {
      /* ignore */
    }
  };

  const markAll = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));

    try {
      await api.patch("/notifications/read-all");
    } catch {
      /* ignore */
    }
  };

  const clearAll = async () => {
    setItems([]);

    try {
      await api.delete("/notifications");
    } catch {
      /* ignore */
    }
  };

  if (!role) return null;

  return (
    <>
      <div className="relative" ref={boxRef}>
        <button
          type="button"
          className="d-btn-ghost relative !px-3"
          onClick={() => setOpen((v) => !v)}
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
              <h3 className="serif text-xl font-semibold">Notifications</h3>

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
                {items.map((n) => (
                  <li key={n._id}>
                    <button
                      type="button"
                      onClick={() => markRead(n)}
                      className={`flex w-full items-start gap-3 border-b border-[rgba(243,183,211,.08)] px-4 py-3 text-left transition hover:bg-white/5 ${
                        n.isRead ? "opacity-60" : ""
                      }`}
                    >
                      <span
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: DOT[n.type] || "#ff4d9d" }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">{n.title}</span>
                        <span className="d-muted block text-sm leading-snug">
                          {n.message}
                        </span>
                        <span className="d-muted mt-0.5 block text-xs">
                          {relTime(n.createdAt)}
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
          <style>{`@keyframes pw-toast{from{opacity:0;transform:translateX(28px)}to{opacity:1;transform:none}}`}</style>

          {toasts.map((n) => (
            <div
              key={n._id}
              className="d-panel"
              style={{
                pointerEvents: "auto",
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                padding: 16,
                background: "rgba(18,6,15,.97)",
                border: `1px solid ${DOT[n.type] || "#ff4d9d"}`,
                color: "#fbeaf2",
                animation: "pw-toast .3s ease-out",
              }}
            >
              <span
                className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: DOT[n.type] || "#ff4d9d" }}
              />

              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                style={{ color: "inherit" }}
                onClick={() => {
                  dismiss(n._id);
                  markRead(n);
                  onOpenBoard?.();
                }}
              >
                <span className="block text-sm font-semibold">{n.title}</span>
                <span className="d-muted block text-sm leading-snug">{n.message}</span>
              </button>

              <button
                type="button"
                aria-label="Dismiss"
                className="text-[#c9a5b6] hover:text-white"
                onClick={() => dismiss(n._id)}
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
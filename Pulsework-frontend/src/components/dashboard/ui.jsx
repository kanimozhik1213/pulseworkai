
import { useEffect, useState, useRef } from "react";
import { X, Sparkles, Camera } from "lucide-react";
import { capacityState, workloadPct } from "./data";

// ==========================================
// AVATAR WITH PROFILE IMAGE UPLOAD SUPPORT
// ==========================================

export function Avatar({
  name = "",
  size = 38,
  imageUrl = "",
  editable = false,
  onImageSelect,
}) {
  const fileInputRef = useRef(null);

  const hue =
    ([...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 60) + 300;

  const initials = name
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];

    if (file && onImageSelect) {
      onImageSelect(file);
    }

    event.target.value = "";
  };

  return (
    <>
      <div
        onClick={() => editable && fileInputRef.current?.click()}
        title={editable ? "Click to change profile picture" : name}
        className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-white ${
          editable ? "cursor-pointer group" : ""
        }`}
        style={{
          width: size,
          height: size,
          fontSize: size * 0.38,
          background: `linear-gradient(135deg,hsl(${hue} 60% 38%),hsl(${(hue + 40) % 360} 70% 55%))`,
        }}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`${name} profile`}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          initials
        )}

        {editable && (
          <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition group-hover:opacity-100">
            <Camera size={size * 0.35} />
          </div>
        )}
      </div>

      {editable && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={handleFileChange}
        />
      )}
    </>
  );
}

// ==========================================
// PRIORITY BADGE
// ==========================================

const PRIORITY = {
  High: {
    c: "#fecaca",
    bg: "rgba(239,68,68,.16)",
    bd: "rgba(239,68,68,.5)",
  },
  Medium: {
    c: "#fde68a",
    bg: "rgba(234,179,8,.14)",
    bd: "rgba(234,179,8,.5)",
  },
  Low: {
    c: "#bbf7d0",
    bg: "rgba(34,197,94,.14)",
    bd: "rgba(34,197,94,.45)",
  },
};

export function PriorityBadge({ priority }) {
  const p = PRIORITY[priority] || PRIORITY.Low;

  return (
    <span
      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{
        color: p.c,
        background: p.bg,
        border: `1px solid ${p.bd}`,
      }}
    >
      {priority}
    </span>
  );
}

// ==========================================
// MODAL
// ==========================================

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onClose();

    window.addEventListener("keydown", h);

    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-start overflow-y-auto bg-black/70 p-4 backdrop-blur-sm sm:place-items-center"
      onMouseDown={(e) =>
        e.target === e.currentTarget && onClose()
      }
    >
      <div
        className={`d-panel my-6 w-full ${
          wide ? "max-w-2xl" : "max-w-md"
        } p-6`}
        style={{ background: "#1a0b16" }}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="serif text-3xl font-semibold">{title}</h2>

          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1 text-[#c9a5b6] hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}

// ==========================================
// CAPACITY METER
// ==========================================

export function CapacityMeter({ active }) {
  const s = capacityState(active);
  const pct = workloadPct(active);

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span
          className="font-semibold"
          style={{ color: s.color }}
        >
          {s.label}
        </span>

        <span className="d-muted">{pct}% capacity</span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{
            width: `${pct}%`,
            background: s.color,
          }}
        />
      </div>
    </div>
  );
}

// ==========================================
// AI BUTTON
// ==========================================

export function AiButton({
  loading,
  onClick,
  children,
  disabled,
  className = "",
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading || disabled}
      className={`d-ai ${className}`}
    >
      {loading && <span className="d-sheen" />}

      <Sparkles size={15} />

      {loading ? "AI is thinking..." : children}
    </button>
  );
}

// ==========================================
// TYPING TEXT
// ==========================================

export function TypingText({ text, speed = 16 }) {
  const [n, setN] = useState(0);

  useEffect(() => {
    setN(0);

    const id = setInterval(() => {
      setN((v) => {
        if (v >= text.length) {
          clearInterval(id);
          return v;
        }

        return v + 1;
      });
    }, speed);

    return () => clearInterval(id);
  }, [text, speed]);

  return (
    <span>
      {text.slice(0, n)}

      {n < text.length && (
        <span className="d-caret">|</span>
      )}
    </span>
  );
}

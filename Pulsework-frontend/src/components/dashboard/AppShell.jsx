
import { useLocation, useNavigate } from "react-router-dom";
import { Suspense, lazy, useEffect, useState } from "react";

import {
  House,
  LayoutDashboard,
  KanbanSquare,
  UserPlus,
  UserRound,
  LogOut,
  Globe,
  LockKeyhole,
  Users,
  FolderKanban,
} from "lucide-react";

import { AppProvider, useApp } from "./AppContext";
import NotificationCenter from "./NotificationCenter";

import { Avatar } from "./ui";
import logo from "../ui/logo.webp";
import robot from "../ui/ai-robot.webp";

const PulseDashboard = lazy(() => import("./PulseDashboard"));
const TaskBoard = lazy(() => import("./TaskBoard"));
const TeamDirectory = lazy(() => import("./TeamDirectory"));
const EmployeeProfile = lazy(() => import("./EmployeeProfile"));
const TaskGroups = lazy(() => import("./TaskGroups"));
const GroupProjects = lazy(() => import("./GroupProjects"));
const TeamDashboard = lazy(() => import("./TeamDashboard"));

const PULSE_PATH =
  "M0 100 H140 L160 100 L172 60 L184 100 L200 100 " +
  "L214 112 L228 70 L240 100 H330 L346 100 L358 18 L376 178 L392 100 H470 " +
  "L486 100 L498 62 L510 100 L526 100 L540 112 L554 78 L566 100 H700 " +
  "L716 100 L728 40 L744 150 L758 100 H860 L876 100 L888 66 L900 100 " +
  "L914 100 L926 108 L938 76 L950 100 H1200";

const css = `
.dash {
  position:relative;
  isolation:isolate;
  font-family:'Jost',system-ui,sans-serif;
  color:#fbeaf2;
  min-height:100vh;
  background:#12060f;
  overflow:visible;
}

.dash .serif { font-family:'Cormorant Garamond',Georgia,serif; }
.dash .script { font-family:'Pinyon Script',cursive; font-weight:400; }

.d-glow {
  position:fixed;
  inset:0;
  z-index:-4;
  pointer-events:none;
  background:radial-gradient(45% 55% at 16% 48%,rgba(200,40,190,.32),transparent 70%);
}

.d-robot {
  position:fixed;
  z-index:-2;
  left:-8vw;
  top:0;
  height:100vh;
  height:100dvh;
  width:auto;
  max-width:none;
  max-height:none;
  object-fit:contain;
  object-position:left center;
  pointer-events:none;
  -webkit-mask-image:linear-gradient(90deg,#000 65%,transparent 100%);
  mask-image:linear-gradient(90deg,#000 65%,transparent 100%);
  transition:opacity .4s;
}

.d-robot.dim { opacity:.35; }

.d-shade {
  position:fixed;
  inset:0;
  z-index:-1;
  pointer-events:none;
  background:
    linear-gradient(180deg,#12060f 0%,rgba(18,6,15,0) 14%),
    linear-gradient(0deg,rgba(18,6,15,.7) 0%,rgba(18,6,15,0) 25%);
}

.d-pulse {
  position:fixed;
  z-index:-3;
  left:0;
  top:22vh;
  width:100vw;
  height:170px;
  overflow:visible;
  pointer-events:none;
}

.d-track,.d-fly {
  fill:none;
  stroke-linecap:round;
  stroke-linejoin:round;
}

.d-track { stroke:rgba(255,77,157,.22); stroke-width:2; }

.d-fly {
  stroke-dashoffset:1;
  animation-duration:4.2s;
  animation-timing-function:linear;
  animation-iteration-count:infinite;
}

.d-fly--glow {
  stroke:#ff4d9d;
  stroke-width:12;
  opacity:.9;
  stroke-dasharray:.3 3;
  animation-name:d-long;
}

.d-fly--long {
  stroke:#ff4d9d;
  stroke-width:3;
  opacity:.45;
  stroke-dasharray:.3 3;
  animation-name:d-long;
}

.d-fly--mid {
  stroke:#ff8fc4;
  stroke-width:3.5;
  opacity:.85;
  stroke-dasharray:.12 3;
  animation-name:d-mid;
}

.d-fly--head {
  stroke:#fff;
  stroke-width:4.5;
  stroke-dasharray:.03 3;
  animation-name:d-head;
  filter:drop-shadow(0 0 6px #ff4d9d) drop-shadow(0 0 14px #ff4d9d);
}

@keyframes d-long {
  0% { stroke-dashoffset:.3; }
  85%,100% { stroke-dashoffset:-1; }
}

@keyframes d-mid {
  0% { stroke-dashoffset:.12; }
  85%,100% { stroke-dashoffset:-1.18; }
}

@keyframes d-head {
  0% { stroke-dashoffset:.03; }
  85%,100% { stroke-dashoffset:-1.27; }
}

@media (max-width:900px) {
  .d-robot { opacity:.25; left:0; }
  .d-robot.dim { opacity:.15; }
  .d-pulse { top:24vh; height:130px; }
}

@media (prefers-reduced-motion:reduce) {
  .d-fly { animation:none; }
  .d-fly--glow,.d-fly--long,.d-fly--mid { display:none; }
}

.d-muted { color:#c9a5b6; }

.d-panel {
  background:rgba(24,9,20,.62);
  backdrop-filter:blur(10px);
  -webkit-backdrop-filter:blur(10px);
  border:1px solid rgba(243,183,211,.18);
  border-radius:20px;
  box-shadow:0 14px 34px rgba(0,0,0,.35);
}

.d-label {
  display:block;
  margin-bottom:.3rem;
  margin-left:.2rem;
  font-size:.72rem;
  letter-spacing:.16em;
  text-transform:uppercase;
  color:#d98aab;
  font-weight:500;
}

.d-field {
  width:100%;
  border-radius:12px;
  padding:.6rem .9rem;
  background:rgba(18,6,15,.9);
  color:#fbeaf2;
  border:1px solid rgba(217,138,171,.4);
  outline:none;
  font:inherit;
  font-size:.92rem;
  transition:border .15s,box-shadow .15s;
}

.d-field:focus {
  border-color:#ff4d9d;
  box-shadow:0 0 0 3px rgba(255,77,157,.2);
}

.d-field::placeholder { color:#c9a5b6; opacity:.7; }
.d-field option { background:#12060f; color:#fbeaf2; }
.d-field[type="date"] { color-scheme:dark; }

.d-pill {
  width:100%;
  border-radius:999px;
  padding:.8rem 1.3rem;
  background:rgba(18,6,15,.9);
  color:#fbeaf2;
  border:1.5px solid rgba(217,138,171,.45);
  outline:none;
  font:inherit;
  font-size:.92rem;
  transition:border .15s,box-shadow .15s;
}

.d-pill:focus {
  border-color:#ff4d9d;
  box-shadow:0 0 0 3px rgba(255,77,157,.22);
}

.d-pill::placeholder { color:#c9a5b6; opacity:.8; }

.d-btn {
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:.4rem;
  border-radius:999px;
  padding:.55rem 1.2rem;
  font-weight:600;
  background:#b8386d;
  color:#fff;
  cursor:pointer;
  border:1px solid #b8386d;
  transition:background .2s,box-shadow .2s;
}

.d-btn:hover {
  background:#cc4a82;
  box-shadow:0 0 20px rgba(255,77,157,.4);
}

.d-btn:disabled { opacity:.5; cursor:not-allowed; }

.d-btn-ghost {
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:.4rem;
  border-radius:999px;
  padding:.45rem 1rem;
  font-weight:500;
  color:#f3b7d3;
  background:transparent;
  border:1px solid #d98aab;
  cursor:pointer;
  transition:box-shadow .2s,background .2s;
}

.d-btn-ghost:hover {
  background:rgba(217,138,171,.1);
  box-shadow:0 0 18px rgba(255,77,157,.25);
}

.d-btn-ghost:disabled { opacity:.35; cursor:not-allowed; }

.d-ai {
  position:relative;
  overflow:hidden;
  display:inline-flex;
  align-items:center;
  gap:.4rem;
  border-radius:999px;
  padding:.5rem 1.1rem;
  font-weight:600;
  color:#fff;
  cursor:pointer;
  border:1.5px solid transparent;
  background:linear-gradient(#1a0b22,#1a0b22) padding-box,linear-gradient(90deg,#6366f1,#a855f7,#ec4899) border-box;
  box-shadow:0 0 18px rgba(139,92,246,.35);
  transition:box-shadow .2s;
}

.d-ai:hover { box-shadow:0 0 28px rgba(168,85,247,.6); }
.d-ai:disabled { cursor:wait; }

.d-sheen {
  position:absolute;
  inset:0;
  background:linear-gradient(100deg,transparent 20%,rgba(255,255,255,.3) 50%,transparent 80%);
  transform:translateX(-100%);
  animation:d-sheen .9s linear infinite;
}

@keyframes d-sheen { to { transform:translateX(100%); } }

.d-shimmer {
  background:linear-gradient(90deg,rgba(255,255,255,.05),rgba(255,255,255,.18),rgba(255,255,255,.05));
  background-size:200% 100%;
  animation:d-shim 1.1s linear infinite;
}

@keyframes d-shim { to { background-position:-200% 0; } }
.d-caret { animation:d-blink 1s steps(1) infinite; }
@keyframes d-blink { 50% { opacity:0; } }
.d-live { animation:d-pulse 1.4s ease-in-out infinite; }
@keyframes d-pulse { 50% { opacity:.3; } }

.d-ai-box {
  border-radius:16px;
  padding:1rem 1.2rem;
  border:1px solid rgba(139,92,246,.45);
  backdrop-filter:blur(10px);
  background:linear-gradient(120deg,rgba(99,102,241,.2),rgba(236,72,153,.14));
}

.d-tag {
  border-radius:999px;
  padding:.1rem .6rem;
  font-size:.72rem;
  background:rgba(243,183,211,.1);
  border:1px solid rgba(243,183,211,.22);
  color:#f3b7d3;
}

.d-col {
  border-radius:20px;
  padding:.9rem;
  background:rgba(18,6,15,.5);
  backdrop-filter:blur(6px);
  border:1px dashed rgba(243,183,211,.22);
  min-height:280px;
  transition:border-color .15s,background .15s;
}

.d-col.over {
  border-color:#ff4d9d;
  background:rgba(184,56,109,.16);
}

.d-card {
  border-radius:16px;
  padding:.85rem;
  background:rgba(34,13,28,.88);
  border:1px solid rgba(243,183,211,.16);
  transition:transform .15s,border-color .15s;
}

.d-card:hover {
  border-color:rgba(255,77,157,.5);
  transform:translateY(-2px);
}

.d-nav {
  display:inline-flex;
  align-items:center;
  gap:.5rem;
  border-radius:999px;
  padding:.5rem 1.05rem;
  color:#e8cfdc;
  cursor:pointer;
  font-weight:500;
  transition:background .15s,box-shadow .15s;
}

.d-nav:hover { background:rgba(243,183,211,.1); }

.d-nav.active {
  background:#b8386d;
  color:#fff;
  box-shadow:0 0 18px rgba(255,77,157,.4);
}
`;

const NAV = [
  { key: "home", label: "Home", icon: House },
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "board", label: "Task Board", icon: KanbanSquare },
  { key: "team", label: "Add Employee", icon: UserPlus, managerOnly: true },
  { key: "groups", label: "Task Groups", icon: Users },
  { key: "projects", label: "Group Projects", icon: FolderKanban },
  { key: "profile", label: "My Profile", icon: UserRound, employeeOnly: true },
];

function Frame({ dim, children }) {
  return (
    <div className="dash">
      <style>{css}</style>
      <div className="d-glow" aria-hidden="true" />

      <svg
        className="d-pulse"
        viewBox="0 0 1200 190"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <filter id="dBlur" x="-5%" y="-60%" width="110%" height="220%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
        </defs>

        <path d={PULSE_PATH} className="d-track" />
        <path d={PULSE_PATH} pathLength="1" className="d-fly d-fly--glow" filter="url(#dBlur)" />
        <path d={PULSE_PATH} pathLength="1" className="d-fly d-fly--long" />
        <path d={PULSE_PATH} pathLength="1" className="d-fly d-fly--mid" />
        <path d={PULSE_PATH} pathLength="1" className="d-fly d-fly--head" />
      </svg>

      <img src={robot} alt="" className={`d-robot ${dim ? "dim" : ""}`} decoding="async" />
      <div className="d-shade" aria-hidden="true" />
      {children}
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <img
        src={logo}
        alt="PulseWorks-AI"
        className="h-10 w-10 shrink-0 rounded-xl object-cover"
      />
      <span className="serif hidden text-xl font-bold tracking-[0.18em] sm:inline">
        PULSEWORKS<span className="text-[#d98aab]">-AI</span>
      </span>
    </div>
  );
}

function LoginScreen({ onExit }) {
  const { loginManager, loginEmployee, employeesError } = useApp();

  const [type, setType] = useState("manager");
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const switchType = (newType) => {
    setType(newType);
    setError("");
    setPassword("");
    setEmployeeId("");
  };

  const submit = async (event) => {
    event.preventDefault();

    if (busy) return;

    setError("");
    setBusy(true);

    try {
      const result =
        type === "manager"
          ? await loginManager(password)
          : await loginEmployee(employeeId, password);

      if (!result?.success) {
        setError(result?.message || "Login failed. Please try again.");
      }
    } catch (err) {
      setError(err?.message || "Unable to login. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-[rgba(243,183,211,.12)] bg-[rgba(18,6,15,.82)] backdrop-blur-md">
        <div className="flex items-center justify-between px-4 py-3 md:px-8">
          <Brand />
          {onExit && (
            <button type="button" className="d-btn-ghost" onClick={onExit}>
              <Globe size={16} />
              Back to website
            </button>
          )}
        </div>
      </header>

      <main className="flex min-h-[calc(100vh-72px)] items-center justify-center px-4 py-10 md:justify-end md:pr-[8vw]">
        <div
          className="d-panel w-full max-w-md p-8 md:p-10"
          style={{ background: "rgba(18,6,15,.82)" }}
        >
          <p className="text-center text-xs tracking-[0.3em] text-[#d98aab]">
            PULSEWORKS-AI
          </p>

          <h2 className="serif mt-2 text-center text-4xl font-semibold leading-tight">
            Welcome <span className="script text-5xl text-[#f3b7d3]">Back</span>
          </h2>

          <p className="d-muted mt-3 text-center text-sm">
            Sign in to continue to your workspace.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-1 rounded-full border border-[#d98aab]/50 p-1">
            {[
              { key: "manager", label: "Manager", icon: LockKeyhole },
              { key: "employee", label: "Employee", icon: UserRound },
            ].map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => switchType(key)}
                className={`flex items-center justify-center gap-2 rounded-full py-2.5 text-sm font-semibold transition ${
                  type === key ? "bg-[#b8386d] text-white" : "text-[#f3b7d3]"
                }`}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
            {type === "employee" && (
              <div>
                <label className="d-label">Employee ID</label>
                <input
                  className="d-pill"
                  placeholder="Enter your Employee ID"
                  value={employeeId}
                  onChange={(event) => setEmployeeId(event.target.value)}
                  autoComplete="username"
                  required
                />
              </div>
            )}

            <div>
              <label className="d-label">Password</label>
              <input
                type="password"
                className="d-pill"
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </div>

            {error && <p className="ml-3 text-sm text-[#ff9bb8]">{error}</p>}

            {!error && employeesError && (
              <p className="ml-3 text-sm text-[#fde68a]">{employeesError}</p>
            )}

            <button type="submit" disabled={busy} className="d-btn mt-1 w-full !py-3">
              {busy ? "Logging in..." : "Login"}
            </button>
          </form>

          <p className="d-muted mt-5 text-center text-xs">
            {type === "manager"
              ? "Manager access only."
              : "Use the Employee ID and password given by your manager."}
          </p>
        </div>
      </main>
    </>
  );
}

function AppContent({ onExit }) {
  const {
  role,
  me,
  logout,
  employeesLoading,
  uploadProfileImage,
  taskGroups = [],
  groupsLoading = false,
  projectsLoading = false,
  getProjectById,
  getGroupProjectById,
} = useApp();

  const location = useLocation();
  const navigate = useNavigate();

  const [page, setPage] = useState("dashboard");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState("");

  const [selectedProject, setSelectedProject] = useState(null);
  const [projectDetailLoading, setProjectDetailLoading] = useState(false);
  const [projectDetailError, setProjectDetailError] = useState("");

  const isTeamRoute = location.pathname.startsWith("/team/");
  const teamGroupId = isTeamRoute
    ? location.pathname.split("/")[2]
    : null;

  const isProjectRoute = location.pathname.startsWith("/project/");
  const projectId = isProjectRoute
    ? decodeURIComponent(location.pathname.split("/")[2] || "")
    : null;

  const isWorkspaceRoute = isTeamRoute || isProjectRoute;

  const selectedGroup = taskGroups.find(
    (group) =>
      String(group._id || group.id) === String(teamGroupId)
  );

  // Always use the project returned by the backend.
  // Do not use an old cached project when the API returns an error.
  useEffect(() => {
    let cancelled = false;

    const loadProject = async () => {
      if (!isProjectRoute || !projectId) {
        setSelectedProject(null);
        setProjectDetailLoading(false);
        setProjectDetailError("");
        return;
      }

      setSelectedProject(null);
      setProjectDetailLoading(true);
      setProjectDetailError("");

      const fetchProject =
        typeof getProjectById === "function"
          ? getProjectById
          : getGroupProjectById;

      if (typeof fetchProject !== "function") {
        setProjectDetailLoading(false);
        setProjectDetailError(
          "Project loading function is missing in AppContext."
        );
        return;
      }

      try {
        const result = await fetchProject(projectId);

        if (cancelled) return;

        if (result?.success === false) {
          throw new Error(
            result.message || "Unable to load this project."
          );
        }

        const fetchedProject =
          result?.project ||
          result?.data?.project ||
          (result?.data && (result.data.id || result.data._id)
            ? result.data
            : null) ||
          (result?.id || result?._id ? result : null);

        if (!fetchedProject) {
          throw new Error("The server did not return a valid project.");
        }

        const actualId = String(
          fetchedProject._id || fetchedProject.id || ""
        );

        // Never display a project different from the requested URL ID.
        if (actualId !== String(projectId)) {
          throw new Error(
            `Project ID mismatch. Requested: ${projectId}. Server returned: ${actualId}.`
          );
        }

        setSelectedProject({
          ...fetchedProject,
          id: actualId,
        });
      } catch (error) {
        if (cancelled) return;

        setSelectedProject(null);
        setProjectDetailError(
          error?.response?.data?.message ||
          error?.message ||
          "Unable to load this project."
        );
      } finally {
        if (!cancelled) {
          setProjectDetailLoading(false);
        }
      }
    };

    loadProject();

    return () => {
      cancelled = true;
    };
  }, [
    isProjectRoute,
    projectId,
    getProjectById,
    getGroupProjectById,
  ]);

  useEffect(() => {
    if (location.pathname === "/manager/createtask" && role === "employee") {
      navigate("/dashboard", { replace: true });
    }

    if (location.pathname === "/employee/createtask") {
      navigate("/dashboard", { replace: true });
    }
  }, [location.pathname, role, navigate]);

  if (!role) {
    return (
      <Frame>
        <LoginScreen onExit={onExit} />
      </Frame>
    );
  }

  if (employeesLoading) {
    return (
      <Frame>
        <div className="grid min-h-screen place-items-center">
          <p className="d-muted">Loading workspace...</p>
        </div>
      </Frame>
    );
  }

  const nav = NAV.filter(
    (item) =>
      (!item.managerOnly || role === "manager") &&
      (!item.employeeOnly || role === "employee")
  );

  const requestedPage = isWorkspaceRoute
    ? isProjectRoute
      ? "projects"
      : "groups"
    : location.pathname === "/manager/createtask" && role === "manager"
      ? "board"
      : page;

  const current = nav.some((item) => item.key === requestedPage)
    ? requestedPage
    : "dashboard";

  const handleNavigate = (target, status = "all") => {
    setSelectedStatus(status);
    setPage(target);

    if (
      isWorkspaceRoute ||
      location.pathname === "/manager/createtask" ||
      location.pathname === "/employee/createtask"
    ) {
      navigate("/dashboard", { replace: true });
    }
  };

  const handleLogout = () => {
    logout();
    setPage("dashboard");
    setSelectedProject(null);
    setProjectDetailError("");
    navigate("/dashboard", { replace: true });
  };

  const handleProfileImage = async (file) => {
    if (!me?.employeeId) return;

    setProfileBusy(true);
    setProfileMsg("");

    try {
      const result = await uploadProfileImage(me.employeeId, file);

      setProfileMsg(
        result?.success
          ? "Profile picture updated!"
          : result?.message || "Profile picture upload failed."
      );
    } catch (err) {
      setProfileMsg(err?.message || "Profile picture upload failed.");
    } finally {
      setProfileBusy(false);
    }

    setTimeout(() => setProfileMsg(""), 4000);
  };

  const handleBackFromTeam = () => {
    setPage(isProjectRoute ? "projects" : "groups");
    setSelectedProject(null);
    setProjectDetailError("");
    navigate("/dashboard", { replace: true });
  };

  return (
    <Frame dim={isWorkspaceRoute || (current !== "dashboard" && current !== "home")}>
      <header className="sticky top-0 z-20 border-b border-[rgba(243,183,211,.12)] bg-[rgba(18,6,15,.82)] backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 md:px-8">
          <Brand />

          <nav className="flex flex-wrap items-center gap-1">
            {nav.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => handleNavigate(key)}
                className={`d-nav ${current === key ? "active" : ""}`}
              >
                <Icon size={17} className="shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-3">
            <NotificationCenter
              key={`${role}-${me?.id || me?.employeeId || "user"}`}
              onOpenBoard={() => handleNavigate("board")}
            />

            {role === "employee" && me && (
              <Avatar
                name={me.name}
                size={40}
                imageUrl={me.profileImage?.url || ""}
                editable={!profileBusy}
                onImageSelect={handleProfileImage}
              />
            )}

            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold leading-tight">
                {role === "manager" ? "Manager" : me?.name}
              </p>

              <p className="text-xs text-[#d98aab]">
                {role === "manager"
                  ? "Administrator"
                  : `${me?.role} · ${me?.employeeId}`}
              </p>

              {profileBusy && (
                <p className="text-xs text-[#c4b5fd]">Uploading...</p>
              )}

              {profileMsg && (
                <p className="max-w-[200px] text-xs text-[#c4b5fd]">
                  {profileMsg}
                </p>
              )}
            </div>

            {onExit && (
              <button
                type="button"
                className="d-btn-ghost"
                onClick={onExit}
                title="Back to website"
              >
                <Globe size={16} />
                <span className="hidden lg:inline">Website</span>
              </button>
            )}

            <button
              type="button"
              className="d-btn-ghost"
              onClick={handleLogout}
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1400px] p-4 md:p-8">
        <Suspense
          fallback={
            <div className="d-panel p-8 text-center">
              <p className="d-muted">Loading view...</p>
            </div>
          }
        >
        {/* TASK GROUP AND GROUP PROJECT WORKSPACES */}

        {isWorkspaceRoute && (
          isTeamRoute ? (
            groupsLoading ? (
              <div className="d-panel p-8 text-center">
                <p className="d-muted">Loading team dashboard...</p>
              </div>
            ) : selectedGroup ? (
              <TeamDashboard
                key={`team-${teamGroupId}`}
                group={selectedGroup}
                onBack={handleBackFromTeam}
              />
            ) : (
              <div className="d-panel p-8 text-center">
                <h2 className="serif text-3xl font-semibold">
                  Team not found
                </h2>

                <p className="d-muted mt-2">
                  This team may have been deleted or you may not have access.
                </p>

                <button
                  type="button"
                  className="d-btn mt-5"
                  onClick={handleBackFromTeam}
                >
                  Back to Task Groups
                </button>
              </div>
            )
          ) : projectDetailLoading || projectsLoading ? (
            <div className="d-panel p-8 text-center">
              <p className="d-muted">Loading Group Project...</p>
            </div>
          ) : selectedProject ? (
            <TeamDashboard
              key={`project-${selectedProject.id}`}
              group={selectedProject}
              onBack={handleBackFromTeam}
            />
          ) : (
            <div className="d-panel p-8 text-center">
              <h2 className="serif text-3xl font-semibold">
                Project could not be loaded
              </h2>

              <p className="d-muted mt-2">
                {projectDetailError ||
                  "The project was not returned by the server."}
              </p>

              <button
                type="button"
                className="d-btn mt-5"
                onClick={handleBackFromTeam}
              >
                Back to Group Projects
              </button>
            </div>
          )
        )}

        {/* HOME */}

        {!isWorkspaceRoute && current === "home" && (
          <section className="d-panel p-6 md:p-10">
            <p className="text-xs tracking-[0.3em] text-[#d98aab]">
              PULSEWORKS-AI
            </p>

            <h1 className="serif mt-3 text-4xl font-semibold md:text-5xl">
              Welcome to PulseWorks-AI
            </h1>

            <p className="d-muted mt-3">
              Your workspace starts here.
            </p>
          </section>
        )}

        {/* DASHBOARD */}

        {!isWorkspaceRoute && current === "dashboard" && (
          <PulseDashboard onNavigate={handleNavigate} />
        )}

        {/* TASK BOARD */}

        {!isWorkspaceRoute && current === "board" && (
          <TaskBoard
            selectedStatus={selectedStatus}
            onShowAll={() => setSelectedStatus("all")}
            onNavigate={handleNavigate}
          />
        )}

        {/* ADD EMPLOYEE */}

        {!isWorkspaceRoute && current === "team" && role === "manager" && (
          <TeamDirectory />
        )}

        {/* EMPLOYEE PROFILE */}

        {!isWorkspaceRoute && current === "profile" && role === "employee" && (
          <EmployeeProfile />
        )}

        {/* TASK GROUPS */}

        {!isWorkspaceRoute && current === "groups" && (
          <TaskGroups />
        )}

        {/* GROUP PROJECTS */}

        {!isWorkspaceRoute && current === "projects" && (
          <GroupProjects />
        )}
        </Suspense>
      </main>
    </Frame>
  );
}

export default function AppShell({ onExit }) {
  return (
    <AppProvider>
      <AppContent onExit={onExit} />
    </AppProvider>
  );
}

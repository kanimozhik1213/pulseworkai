
import { Suspense, lazy, useState } from "react";

import PulseHero from "./PulseHero";
import logo from "./logo.webp";

const PulseBackground = lazy(() => import("./PulseBackground"));
const RegisterForm = lazy(() => import("./RegisterForm"));
const Createtaskform = lazy(() => import("./Createtaskform"));
const AppShell = lazy(() => import("../dashboard/AppShell"));

const styles = `
.pw {
  --berry:#b8386d;
  --pink:#f3b7d3;
  --pink-mid:#d98aab;
  --line:#ff4d9d;
  --ink:#fbeaf2;
  --mute:#c9a5b6;
  font-family:'Jost',system-ui,sans-serif;
  color:var(--ink);
  width:100%;
  min-width:0;
  min-height:100vh;
  margin:0;
  padding:0;
  background:#12060f;
  overflow-x:hidden;
}

.script { font-family:'Pinyon Script',cursive; font-weight:400; }
.serif { font-family:'Cormorant Garamond',Georgia,serif; }

.glass {
  background:rgba(18,6,15,.85);
  backdrop-filter:blur(14px);
  border-bottom:1px solid rgba(243,183,211,.12);
}

.btn {
  border-radius:999px;
  padding:.7rem 1.6rem;
  font-weight:500;
  letter-spacing:.03em;
  cursor:pointer;
  transition:all .2s;
}

.btn:focus-visible {
  outline:3px solid #ff8fc4;
  outline-offset:3px;
}

.btn-pink {
  background:var(--berry);
  border:1px solid var(--berry);
  color:#fff;
}

.btn-pink:hover {
  background:#cc4a82;
  box-shadow:0 0 22px rgba(255,77,157,.45);
}

.btn-line {
  border:1px solid var(--pink-mid);
  color:var(--pink);
  background:transparent;
}

.btn-line:hover {
  background:rgba(243,183,211,.1);
  box-shadow:0 0 22px rgba(255,77,157,.25);
}

.panel {
  background:rgba(18,6,15,.78);
  backdrop-filter:blur(8px);
  border:1px solid rgba(243,183,211,.18);
  border-radius:28px;
  box-shadow:0 20px 44px rgba(0,0,0,.35);
}

.muted { color:var(--mute); }

.pw-logo {
  width:48px;
  height:48px;
  object-fit:contain;
  display:block;
  flex-shrink:0;
  border-radius:12px;
}

.pw-brand {
  display:flex;
  align-items:center;
  gap:12px;
  text-decoration:none;
}

.learn-section {
  max-width:1000px;
  margin:0 auto;
}

.learn-card {
  padding:28px;
  border-radius:24px;
  background:rgba(18,6,15,.78);
  border:1px solid rgba(243,183,211,.18);
}

.learn-card h2 {
  color:#f3b7d3;
  font-family:'Cormorant Garamond',Georgia,serif;
  font-size:1.8rem;
  font-weight:600;
  margin-bottom:10px;
}

.learn-card p {
  color:#c9a5b6;
  line-height:1.8;
}

@media(max-width:640px) {
  .pw-header { padding:12px 16px; }
  .pw-brand-name {
    font-size:17px;
    letter-spacing:.1em;
  }
}
`;

function LandingPage({ initialPage = "home" }) {
  const [page, setPage] = useState(initialPage);
  const [tasks, setTasks] = useState([]);

  const addTask = (data) => {
    setTasks((previousTasks) => [...previousTasks, data]);
    setPage("taskmanager");
  };

  return (
    <div className="pw">
      <style>{styles}</style>

      {page !== "dashboard" && page !== "login" && (
        <header className="pw-header glass sticky top-0 z-20 flex w-full items-center px-5 py-4 md:px-8 lg:px-12">
          <button
            type="button"
            onClick={() => setPage("home")}
            className="pw-brand"
            aria-label="PulseWorks home"
          >
            <img
              src={logo}
              alt="PulseWorks AI Logo"
              className="pw-logo"
            />

            <span className="serif pw-brand-name text-2xl font-bold tracking-[0.2em]">
              PULSEWORKS<span className="text-[#d98aab]">-AI</span>
            </span>
          </button>
        </header>
      )}

      {page === "dashboard" && (
        <Suspense fallback={<div className="grid min-h-screen place-items-center text-[#c9a5b6]">Loading workspace...</div>}>
          <AppShell />
        </Suspense>
      )}

      {page === "home" && (
        <PulseHero
          onStart={() => setPage("register")}
          onFeatures={() => setPage("features")}
        />
      )}

      {/* Learn More */}
      {page === "features" && (
        <Suspense fallback={null}>
        <PulseBackground dim>
          <main className="px-5 py-16 md:px-10">
            <div className="learn-section">

              <div className="text-center">
                <p className="text-sm tracking-[.35em] text-[#d98aab]">
                  DISCOVER PULSEWORKS-AI
                </p>

                <h1 className="serif mt-4 text-5xl font-semibold md:text-6xl">
                  About{" "}
                  <span className="script text-6xl text-[#f3b7d3] md:text-7xl">
                    PulseWorks
                  </span>
                </h1>

                <p className="muted mx-auto mt-5 max-w-2xl text-base leading-8 md:text-lg">
                  PulseWorks-AI is a smart team and task management
                  platform designed to make everyday work easier,
                  more organized, and more productive.
                </p>
              </div>

              <div className="learn-card mt-12">
                <h2>What is PulseWorks-AI?</h2>
                <p>
                  PulseWorks-AI brings managers and employees together
                  in one workspace. It helps teams organize projects,
                  assign responsibilities, monitor progress, and
                  communicate more effectively.
                </p>
              </div>

              <div className="mt-6 grid gap-6 md:grid-cols-2">
                <div className="learn-card">
                  <h2>For Managers</h2>
                  <p>
                    Managers can create and assign tasks, manage
                    employees, organize group projects, upload project
                    reports, and monitor team performance through
                    the dashboard.
                  </p>
                </div>

                <div className="learn-card">
                  <h2>For Employees</h2>
                  <p>
                    Employees can view their assigned tasks, update
                    task progress, access their project information,
                    view permitted project reports, and manage
                    their own work.
                  </p>
                </div>

                <div className="learn-card">
                  <h2>Smart Task Management</h2>
                  <p>
                    Organize work with task assignments, priorities,
                    deadlines, and status tracking. This helps everyone
                    understand what needs to be done and what has
                    already been completed.
                  </p>
                </div>

                <div className="learn-card">
                  <h2>AI-Powered Assistance</h2>
                  <p>
                    The integrated AI assistant helps users understand
                    project information and uploaded reports by
                    answering questions and providing useful
                    explanations based on available information.
                  </p>
                </div>
              </div>

              <div className="learn-card mt-6 text-center">
                <h2>Our Goal</h2>
                <p>
                  Our goal is to simplify teamwork, improve
                  productivity, reduce confusion, and help teams
                  complete their work efficiently with the support
                  of AI.
                </p>
              </div>

              <div className="mt-10 flex flex-wrap justify-center gap-4">
                <button
                  className="btn btn-line"
                  onClick={() => setPage("home")}
                >
                  Back to Home
                </button>

                <button
                  className="btn btn-pink"
                  onClick={() => setPage("register")}
                >
                  Get Started
                </button>
              </div>

            </div>
          </main>
        </PulseBackground>
        </Suspense>
      )}

      {page === "taskmanager" && (
        <Suspense fallback={null}>
        <PulseBackground dim>
          <div className="px-6 py-12 md:px-12">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="serif text-5xl font-semibold">
                  Task Manager
                </h1>
                <p className="muted mt-2">
                  Manage and organize your tasks.
                </p>
              </div>

              <button
                className="btn btn-pink"
                onClick={() => setPage("task")}
              >
                + Create New Task
              </button>
            </div>

            <div className="panel mt-10 p-6 md:p-8">
              <h2 className="serif mb-5 text-3xl font-semibold text-[#f3b7d3]">
                My Tasks ({tasks.length})
              </h2>

              {tasks.length === 0 ? (
                <p className="muted py-10 text-center">
                  No tasks available. Click Create New Task to add one.
                </p>
              ) : (
                <div className="flex flex-col gap-4">
                  {tasks.map((task, index) => (
                    <div
                      key={index}
                      className="rounded-3xl border border-[rgba(243,183,211,.2)] bg-[#12060f] p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="serif text-2xl font-semibold">
                          {task.taskTitle}
                        </h3>
                        <span className="chip">
                          {task.taskStatus}
                        </span>
                      </div>

                      <p className="muted mt-2">
                        {task.description}
                      </p>

                      <div className="muted mt-4 flex flex-wrap gap-5 text-sm">
                        <p>Employee: {task.assignedEmployee}</p>
                        <p>Priority: {task.priority}</p>
                        <p>Due Date: {task.dueDate}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </PulseBackground>
        </Suspense>
      )}

      {page === "register" && (
        <Suspense fallback={<div className="grid min-h-[calc(100vh-72px)] place-items-center text-[#c9a5b6]">Loading...</div>}>
          <PulseBackground>
            <RegisterForm onLogin={() => setPage("login")} />
          </PulseBackground>
        </Suspense>
      )}

      {page === "login" && (
        <Suspense fallback={<div className="grid min-h-screen place-items-center text-[#c9a5b6]">Loading workspace...</div>}>
          <AppShell onExit={() => setPage("register")} />
        </Suspense>
      )}

      {page === "task" && (
        <Suspense fallback={null}>
          <PulseBackground>
            <Createtaskform
              onCreate={addTask}
              onCancel={() => setPage("taskmanager")}
            />
          </PulseBackground>
        </Suspense>
      )}
    </div>
  );
}

export default LandingPage;

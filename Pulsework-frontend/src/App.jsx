
import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";

import Landingpage from "./components/ui/Landingpage";

const AppShell = lazy(() => import("./components/dashboard/AppShell"));
const AIChatbot = lazy(() => import("./components/ui/AIChatbot"));

function RouteFallback() {
  return (
    <div className="grid min-h-screen place-items-center bg-[#12060f] text-[#c9a5b6]">
      <p>Loading workspace...</p>
    </div>
  );
}

function App() {
  return (
    <>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Landingpage />} />

          <Route
            path="/login"
            element={<Landingpage initialPage="login" />}
          />

          <Route
            path="/dashboard"
            element={<AppShell />}
          />

          {/* Team dashboard route */}
          <Route
            path="/team/:groupId"
            element={<AppShell />}
          />

          {/* Group project workspace route */}
          <Route
            path="/project/:projectId"
            element={<AppShell />}
          />

          {/* Manager task creation route */}
          <Route
            path="/manager/createtask"
            element={<AppShell />}
          />

          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />
        </Routes>
      </Suspense>

      <Suspense fallback={null}>
        <AIChatbot />
      </Suspense>
    </>
  );
}

export default App;

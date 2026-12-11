
import { Routes, Route, Navigate } from "react-router-dom";

import Landingpage from "./components/ui/Landingpage";
import AppShell from "./components/dashboard/AppShell";
import AIChatbot from "./components/ui/AIChatbot";

function App() {
  return (
    <>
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

      <AIChatbot />
    </>
  );
}

export default App;

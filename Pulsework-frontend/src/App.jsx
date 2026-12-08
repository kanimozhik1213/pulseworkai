
import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";

import AIChatbot from "./components/ui/AIChatbot";
import Landingpage from "./components/ui/Landingpage";
import LoginForm from "./components/ui/LoginForm";
import AppShell from "./components/dashboard/AppShell";

function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Landingpage />} />
        <Route path="/login" element={<LoginForm />} />

        <Route path="/dashboard" element={<AppShell />} />

        {/* Only the manager can access this route.
            AppShell checks the logged-in role. */}
        <Route
          path="/manager/createtask"
          element={<AppShell />}
        />

        {/* Employees cannot access the create-task route. */}
        <Route
          path="/employee/createtask"
          element={<Navigate to="/dashboard" replace />}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <AIChatbot />
    </>
  );
}

export default App;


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
        {/* Landing page */}
        <Route path="/" element={<Landingpage />} />

        {/* Login page */}
        <Route path="/login" element={<LoginForm />} />

        {/* Main PulseWorks application */}
        <Route path="/dashboard" element={<AppShell />} />

        {/* Default route */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Floating AI Chatbot */}
      <AIChatbot />
    </>
  );
}

export default App;


import { Routes, Route, Navigate } from "react-router-dom";

import Landingpage from "./components/ui/Landingpage";
import LoginForm from "./components/ui/LoginForm";
import AppShell from "./components/dashboard/AppShell";
import AIChatbot from "./components/ui/AIChatbot";

function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Landingpage />} />

        <Route path="/login" element={<LoginForm />} />

        <Route path="/dashboard" element={<AppShell />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <AIChatbot />
    </>
  );
}

export default App;

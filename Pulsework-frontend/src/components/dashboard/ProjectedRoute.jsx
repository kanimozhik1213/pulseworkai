
import { Navigate, Outlet } from "react-router-dom";
import { useApp } from "./AppContext";

const ProtectedRoute = ({ allowedRoles }) => {
  const { role } = useApp();

  if (!role) {
    return <Navigate to="/" replace />;
  }

  if (!allowedRoles.includes(role)) {
    if (role === "employee") {
      return <Navigate to="/employee-dashboard" replace />;
    }

    if (role === "manager") {
      return <Navigate to="/dashboard" replace />;
    }

    return <Navigate to="/" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;

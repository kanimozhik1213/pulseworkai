import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useApp } from "../dashboard/AppContext";

const MANAGER_ALIAS = "manager";
const MANAGER_EMPLOYEE_ID = "manager001";

const loginSchema = z.object({
  employeeId: z.string().trim().min(1, "Enter your Employee ID"),
  password: z.string().min(1, "Enter your password"),
});

function LoginForm({ onRegister }) {
  const { login } = useApp();

  const [loginError, setLoginError] = useState("");
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data) => {
    setLoginError("");
    setLoading(true);

    try {
      const typedId = data.employeeId.trim();

      // "manager" is a shortcut for the manager account
      const employeeId =
        typedId.toLowerCase() === MANAGER_ALIAS
          ? MANAGER_EMPLOYEE_ID
          : typedId;

      // one login for everyone: the account role decides the dashboard
      const result = await login(employeeId, data.password);

      if (!result.success) {
        setLoginError(result.message || "Invalid login details.");
      }
    } catch (error) {
      console.error("Login error:", error);
      setLoginError("Unable to login. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="florals flex min-h-[88vh] w-full items-center justify-center px-4 py-12">
      <span className="bloom pink" style={{ width: 340, height: 340, right: -70, top: -80 }} />
      <span className="bloom mag" style={{ width: 300, height: 300, left: -90, bottom: -60 }} />
      <span className="bloom rose" style={{ width: 240, height: 240, left: "40%", bottom: -110 }} />
      <span className="bloom mag" style={{ width: 180, height: 180, right: 40, bottom: 20 }} />
      <span className="berry" style={{ left: "8%", top: 40 }} />
      <div className="veil" />

      <div className="content fl-card">
        <p className="fl-eyebrow">PULSEWORKS-AI</p>

        <h2 className="serif text-center text-4xl font-semibold leading-tight">
          Welcome <span className="script text-5xl text-[#f3b6cf]">Back</span>
        </h2>

        <p className="muted mt-3 text-center text-sm">
          Login to your PulseWorks-AI account.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 flex flex-col gap-4">
          <div className="grid gap-2">
            <label className="fl-label">Employee ID</label>
            <input
              type="text"
              placeholder="Enter your Employee ID"
              className="fl-field"
              {...register("employeeId")}
            />
            <p className="fl-error">{errors.employeeId?.message}</p>
          </div>

          <div className="grid gap-2">
            <label className="fl-label">Password</label>
            <input
              type="password"
              placeholder="Enter your password"
              className="fl-field"
              {...register("password")}
            />
            <p className="fl-error">{errors.password?.message}</p>
          </div>

          {loginError && (
            <p className="fl-error text-center">
              {loginError}
            </p>
          )}

          <div className="-mt-2 text-right">
            <button
              type="button"
              onClick={() =>
                alert("Please contact the administrator to reset your password.")
              }
              className="text-sm text-[#d98aab] hover:text-[#f3b6cf]"
            >
              Forgot Password?
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="fl-submit mt-2"
          >
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>

        <p className="muted mt-6 text-center text-sm">
          Don't have an account?{" "}
          <button type="button" onClick={onRegister} className="fl-link">
            Sign Up
          </button>
        </p>
      </div>
    </div>
  );
}

export default LoginForm;
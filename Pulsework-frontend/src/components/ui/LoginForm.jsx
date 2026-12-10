
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "react-router-dom";
import api from "../../config/api";

const MANAGER_ALIAS = "manager";
const MANAGER_EMPLOYEE_ID = "manager001";

const loginSchema = z.object({
  employeeId: z.string().trim().min(1, "Enter your Employee ID"),
  password: z.string().min(1, "Enter your password"),
});

const loginStyles = `
  .login-page {
    min-height: 100vh;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 32px 18px;
    position: relative;
    overflow: hidden;
    isolation: isolate;
    background:
      radial-gradient(circle at 12% 15%, rgba(255, 105, 170, .24), transparent 30%),
      radial-gradient(circle at 90% 85%, rgba(174, 55, 139, .28), transparent 32%),
      linear-gradient(135deg, #17051f, #310b2b 52%, #16051f);
    font-family: 'Jost', sans-serif;
  }

  .login-page::before,
  .login-page::after {
    content: "";
    position: absolute;
    width: 340px;
    height: 340px;
    border-radius: 50%;
    filter: blur(75px);
    opacity: .35;
    z-index: -1;
    pointer-events: none;
  }

  .login-page::before {
    background: #ed4c9a;
    top: -150px;
    right: -100px;
  }

  .login-page::after {
    background: #9d35bd;
    bottom: -170px;
    left: -100px;
  }

  .login-card {
    width: 100%;
    max-width: 440px;
    padding: 38px 36px;
    border: 1px solid rgba(255, 205, 232, .22);
    border-radius: 25px;
    background: rgba(39, 13, 42, .88);
    box-shadow: 0 24px 75px rgba(0, 0, 0, .38);
    backdrop-filter: blur(18px);
    position: relative;
    z-index: 1;
  }

  .login-brand {
    color: #f3a7ce;
    text-align: center;
    letter-spacing: 4px;
    font-size: 12px;
    font-weight: 700;
    margin-bottom: 17px;
  }

  .login-title {
    color: #fff0f8;
    text-align: center;
    font-family: 'Cormorant Garamond', serif;
    font-size: 43px;
    line-height: 1.1;
    font-weight: 600;
  }

  .login-title span {
    color: #f3a7ce;
    font-family: 'Pinyon Script', cursive;
    font-size: 52px;
    font-weight: 400;
  }

  .login-subtitle {
    color: #d7b8ce;
    text-align: center;
    font-size: 14px;
    margin-top: 12px;
  }

  .login-form {
    display: flex;
    flex-direction: column;
    gap: 19px;
    margin-top: 30px;
  }

  .login-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .login-label {
    color: #f6d8e9;
    font-size: 13px;
    font-weight: 600;
  }

  .login-input {
    width: 100%;
    min-width: 0;
    height: 49px;
    box-sizing: border-box;
    border: 1px solid rgba(243, 167, 206, .35);
    border-radius: 11px;
    background: rgba(255, 255, 255, .08);
    color: #fff4fa;
    padding: 0 15px;
    outline: none;
    font-size: 14px;
    transition: .2s ease;
  }

  .login-input::placeholder {
    color: #b99caf;
  }

  .login-input:focus {
    border-color: #f3a7ce;
    box-shadow: 0 0 0 3px rgba(243, 167, 206, .13);
  }

  .login-error {
    color: #ff9db6;
    font-size: 12px;
    min-height: 15px;
  }

  .login-forgot {
    display: flex;
    justify-content: flex-end;
    margin-top: -7px;
  }

  .login-forgot button,
  .login-link {
    border: 0;
    background: none;
    color: #f3a7ce;
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
  }

  .login-forgot button:hover,
  .login-link:hover {
    color: #fff0f8;
    text-decoration: underline;
  }

  .login-submit {
    width: 100%;
    min-height: 49px;
    border: 0;
    border-radius: 12px;
    background: linear-gradient(110deg, #e94e9a, #b83bb1);
    color: white;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
    box-shadow: 0 9px 24px rgba(205, 55, 146, .25);
    transition: transform .2s ease, opacity .2s ease;
  }

  .login-submit:hover:not(:disabled) {
    transform: translateY(-2px);
  }

  .login-submit:disabled {
    opacity: .65;
    cursor: not-allowed;
  }

  .login-footer {
    color: #d7b8ce;
    text-align: center;
    font-size: 13px;
    margin-top: 25px;
  }

  @media (max-width: 480px) {
    .login-card {
      padding: 30px 22px;
      border-radius: 20px;
    }

    .login-title {
      font-size: 37px;
    }

    .login-title span {
      font-size: 46px;
    }
  }
`;

function LoginForm({ onRegister, onSuccess }) {
  const navigate = useNavigate();

  const [loginError, setLoginError] = useState("");
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      employeeId: "",
      password: "",
    },
  });

  const onSubmit = async (data) => {
    if (loading) return;

    setLoginError("");
    setLoading(true);

    try {
      const typedId = data.employeeId.trim();

      const employeeId =
        typedId.toLowerCase() === MANAGER_ALIAS
          ? MANAGER_EMPLOYEE_ID
          : typedId;

      const response = await api.post("/employees/login", {
        employeeId,
        password: data.password,
      });

      if (!response.data?.employee) {
        setLoginError("Login failed. Please try again.");
        return;
      }

      if (onSuccess) {
        onSuccess(response.data.employee);
      } else {
        navigate("/dashboard", { replace: true });
      }
    } catch (error) {
      setLoginError(
        error.response?.data?.message ||
          (error.code === "ECONNABORTED"
            ? "Server is taking too long. Please try again."
            : error.request
              ? "Cannot reach the server. Please try again."
              : "Unable to login. Please try again.")
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <style>{loginStyles}</style>

      <div className="login-card">
        <p className="login-brand">PULSEWORKS-AI</p>

        <h2 className="login-title">
          Welcome <span>Back</span>
        </h2>

        <p className="login-subtitle">
          Login to your PulseWorks-AI account.
        </p>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="login-form"
        >
          <div className="login-group">
            <label className="login-label" htmlFor="login-employee-id">
              Employee ID
            </label>

            <input
              id="login-employee-id"
              type="text"
              placeholder="Enter your Employee ID"
              autoComplete="username"
              className="login-input"
              {...register("employeeId")}
            />

            <p className="login-error">
              {errors.employeeId?.message}
            </p>
          </div>

          <div className="login-group">
            <label className="login-label" htmlFor="login-password">
              Password
            </label>

            <input
              id="login-password"
              type="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              className="login-input"
              {...register("password")}
            />

            <p className="login-error">
              {errors.password?.message}
            </p>
          </div>

          {loginError && (
            <p className="login-error" role="alert">
              {loginError}
            </p>
          )}

          <div className="login-forgot">
            <button
              type="button"
              onClick={() =>
                alert("Please contact the administrator to reset your password.")
              }
            >
              Forgot Password?
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="login-submit"
          >
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>

        <p className="login-footer">
          Don't have an account?{" "}
          <button
            type="button"
            onClick={onRegister}
            className="login-link"
          >
            Sign Up
          </button>
        </p>
      </div>
    </div>
  );
}

export default LoginForm;

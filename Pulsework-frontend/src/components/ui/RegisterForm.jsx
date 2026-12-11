
import { useState } from "react";
import api from "../../config/api";

const registerCss = `
@import url('https://fonts.googleapis.com/css2?family=Pinyon+Script&family=Cormorant+Garamond:wght@500;600;700&family=Jost:wght@300;400;500;600&display=swap');

.florals {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: calc(100vh - 72px);
  width: 100%;
  padding: 2.5rem 4vw;
  font-family: 'Jost', system-ui, sans-serif;
  color: #fbeaf2;
  background: transparent;
  overflow: hidden;
}

@media (min-width: 900px) {
  .florals {
    justify-content: flex-end;
    padding-right: 8vw;
  }
}

.florals .bloom,
.florals .berry {
  display: none;
}

.florals .veil {
  background: transparent;
  pointer-events: none;
}

.florals .content.fl-card {
  position: relative;
  z-index: 2;
  width: 100%;
  max-width: 28rem;
  padding: 2rem;
  background: rgba(18, 6, 15, .82);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(243, 183, 211, .18);
  border-radius: 20px;
  box-shadow: 0 14px 34px rgba(0, 0, 0, .35);
}

@media (min-width: 768px) {
  .florals .content.fl-card {
    padding: 2.5rem;
  }
}

.florals .fl-eyebrow {
  text-align: center;
  font-size: .75rem;
  letter-spacing: .3em;
  color: #d98aab;
  margin-bottom: .5rem;
}

.florals h2.serif {
  font-family: 'Cormorant Garamond', Georgia, serif;
  font-size: 2.5rem;
  font-weight: 600;
  line-height: 1.2;
  color: #fbeaf2;
  text-align: center;
}

.florals h2 .script {
  font-family: 'Pinyon Script', cursive;
  font-weight: 400;
  color: #f3b7d3;
}

.florals .muted {
  color: #c9a5b6;
}

.florals form {
  margin-top: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.florals .fl-label {
  display: block;
  margin-bottom: .3rem;
  margin-left: .2rem;
  font-size: .72rem;
  letter-spacing: .16em;
  text-transform: uppercase;
  color: #d98aab;
  font-weight: 500;
}

.florals .fl-field {
  width: 100%;
  border-radius: 999px;
  padding: .8rem 1.3rem;
  background: rgba(18, 6, 15, .9);
  color: #fbeaf2;
  border: 1px solid rgba(217, 138, 171, .45);
  outline: none;
  font-family: 'Jost', system-ui, sans-serif;
  font-size: .92rem;
  transition: border .15s, box-shadow .15s;
}

.florals .fl-field:focus {
  border-color: #ff4d9d;
  box-shadow: 0 0 0 3px rgba(255, 77, 157, .2);
}

.florals .fl-field::placeholder {
  color: #c9a5b6;
  opacity: .8;
}

.florals .fl-error {
  margin: .5rem .2rem 0;
  font-size: .85rem;
  color: #ff9bb8;
}

.florals .fl-submit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  border-radius: 999px;
  padding: .8rem 1.3rem;
  font-family: 'Jost', system-ui, sans-serif;
  font-size: .95rem;
  font-weight: 600;
  background: #b8386d;
  color: #fff;
  cursor: pointer;
  border: 1px solid #b8386d;
  transition: background .2s, box-shadow .2s;
}

.florals .fl-submit:hover {
  background: #cc4a82;
  box-shadow: 0 0 20px rgba(255, 77, 157, .4);
}

.florals .fl-submit:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.florals .fl-link {
  color: #f3b7d3;
  cursor: pointer;
  font-weight: 500;
  transition: color .2s;
}

.florals .fl-link:hover {
  color: #ff8fc4;
  text-decoration: underline;
}
`;

function getErrorMessage(err) {
  const responseData = err.response?.data;
  const message = responseData?.message;

  if (typeof message === "string") {
    return message;
  }

  if (message && typeof message === "object") {
    if (typeof message.message === "string") {
      return message.message;
    }

    if (Array.isArray(message.failed)) {
      return message.failed
        .map((item) =>
          typeof item === "string" ? item : item.message || ""
        )
        .filter(Boolean)
        .join(" ");
    }

    if (typeof message.failed === "string") {
      return message.failed;
    }
  }

  return "Registration failed. Please check your details and try again.";
}

function RegisterForm({ onLogin }) {
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const form = event.currentTarget;
    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    if (
      !data.fullName?.trim() ||
      !data.email?.trim() ||
      !data.password ||
      !data.confirmPassword
    ) {
      setError("Please fill in all required fields.");
      return;
    }

    if (data.password !== data.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);

      const response = await api.post("/employees/register", {
        name: data.fullName.trim(),
        email: data.email.trim().toLowerCase(),
        password: data.password,
      });

      setSuccess(
        typeof response.data?.message === "string"
          ? response.data.message
          : "Registration submitted successfully. Please wait for manager approval."
      );

      form.reset();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <style>{registerCss}</style>

      <div className="florals">
        <span className="bloom pink" />
        <span className="bloom mag" />
        <span className="bloom rose" />
        <span className="berry" />
        <div className="veil" />

        <div className="content fl-card">
          <p className="fl-eyebrow">PULSEWORKS-AI</p>

          <h2 className="serif mt-2 text-center">
            Create{" "}
            <span className="script">
              Account
            </span>
          </h2>

          <p className="muted mt-3 text-center text-sm">
            Register to get started with PulseWorks-AI.
          </p>

          <form onSubmit={handleSubmit}>
            <div>
              <label className="fl-label">Full Name</label>
              <input
                name="fullName"
                placeholder="Enter your full name"
                className="fl-field"
                autoComplete="name"
                required
              />
            </div>

            <div>
              <label className="fl-label">Email</label>
              <input
                name="email"
                type="email"
                placeholder="Enter your email"
                className="fl-field"
                autoComplete="email"
                required
              />
            </div>

            <div>
              <label className="fl-label">Password</label>
              <input
                name="password"
                type="password"
                placeholder="Enter your password"
                className="fl-field"
                autoComplete="new-password"
                required
              />
            </div>

            <div>
              <label className="fl-label">Confirm Password</label>
              <input
                name="confirmPassword"
                type="password"
                placeholder="Confirm your password"
                className="fl-field"
                autoComplete="new-password"
                required
              />
            </div>

            {error && (
              <p className="fl-error" role="alert">
                {error}
              </p>
            )}

            {success && (
              <p className="fl-error" role="status">
                {success}
              </p>
            )}

            <button
              type="submit"
              className="fl-submit"
              disabled={loading}
            >
              {loading ? "Creating Account..." : "Create Account"}
            </button>
          </form>

          <p className="muted mt-5 text-center text-sm">
            Already have an account?{" "}
            <button
              type="button"
              onClick={onLogin}
              className="fl-link"
            >
              Login
            </button>
          </p>
        </div>
      </div>
    </>
  );
}

export default RegisterForm;

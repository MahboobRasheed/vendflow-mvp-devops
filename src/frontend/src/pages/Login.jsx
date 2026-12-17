import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/context.js";
import Icon from "../components/Icon.jsx";
import { ErrorBanner } from "../components/ui.jsx";
import { useAction } from "../lib/hooks.js";

const POINTS = [
  "AI-assisted tender analysis, confirmed by a person before anything is quoted",
  "Director approval on every quotation, with a clear audit trail",
  "Automatic stock checks and purchase requirements for each order",
  "Delivery, invoicing, FBR submission and payment tracking in one place",
];

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const { error, busy, run } = useAction();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  if (user) return <Navigate to="/" replace />;

  async function submit(event) {
    event.preventDefault();
    const ok = await run(async () => {
      await login(username.trim(), password);
      return true;
    });
    if (ok) navigate("/");
  }

  return (
    <main className="auth">
      <section className="auth-hero">
        <div className="brand">
          <span className="logo" aria-hidden="true">
            V
          </span>
          VendFlow
        </div>
        <div>
          <h2>From tender to cash, in one connected workflow.</h2>
          <p>Win more tenders and get paid faster with a single workspace for sales, management, inventory and accounts.</p>
          <ul className="auth-points">
            {POINTS.map((point) => (
              <li key={point}>
                <Icon name="check" size={18} />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="auth-foot">VendFlow MVP &middot; Tender-to-cash platform</p>
      </section>
      <section className="auth-panel">
        <form className="auth-card" onSubmit={submit}>
          <h1>Welcome back</h1>
          <p className="lead">Sign in to your VendFlow workspace.</p>
          <div className="form-stack">
            <label>
              Username
              <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
            </label>
            <label>
              Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            </label>
            <ErrorBanner message={error} />
            <button type="submit" disabled={busy}>
              {busy ? "Signing in..." : "Sign in"}
            </button>
          </div>
          <p className="auth-hint">Demo roles: admin, sales, director, inventory, accounts.</p>
        </form>
      </section>
    </main>
  );
}

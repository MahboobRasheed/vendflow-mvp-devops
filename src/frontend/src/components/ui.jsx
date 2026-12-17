import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { statusTone } from "../lib/status.js";
import Icon from "./Icon.jsx";

export function Card({ title, actions, flush = false, children }) {
  return (
    <section className={flush ? "card flush" : "card"}>
      {(title || actions) && (
        <div className="card-head">
          <h2>{title}</h2>
          <div className="actions">{actions}</div>
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, actions, back }) {
  return (
    <header className="page-head">
      <div>
        {back && (
          <Link className="back" to={back.to}>
            <Icon name="arrow-left" size={16} />
            {back.label}
          </Link>
        )}
        <h1>{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function ErrorBanner({ message }) {
  return message ? (
    <p className="error" role="alert">
      {message}
    </p>
  ) : null;
}

export function StatusBadge({ status, label }) {
  return <span className={`badge tone-${statusTone(status)}`}>{label || status}</span>;
}

export function Loading({ loading, error, children }) {
  if (loading)
    return (
      <div className="loading" role="status">
        <span className="spinner" aria-hidden="true" />
        Loading...
      </div>
    );
  if (error) return <ErrorBanner message={error} />;
  return children;
}

export function SearchInput({ value, onChange, placeholder = "Search" }) {
  return (
    <div className="search">
      <Icon name="search" size={16} />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function EmptyRow({ colSpan, children }) {
  return (
    <tr>
      <td colSpan={colSpan} className="empty">
        {children}
      </td>
    </tr>
  );
}

// Progress tracker for a record's life cycle. `current` is the step waiting for action;
// `complete` marks every step done; `failed` shows the current step as a stop (rejection).
export function Stepper({ steps, current, complete = false, failed = false }) {
  return (
    <ol className="stepper" aria-label="Progress">
      {steps.map((label, i) => {
        const state = complete || i < current ? "done" : i === current ? (failed ? "failed" : "current") : "todo";
        return (
          <li key={label} className={`step ${state}`} aria-current={state === "current" || state === "failed" ? "step" : undefined}>
            <span className="step-dot">{state === "done" ? <Icon name="check" size={15} /> : i + 1}</span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}

export function Modal({ title, onClose, children }) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button type="button" className="ghost icon-btn" aria-label="Close dialog" onClick={onClose}>
            &times;
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

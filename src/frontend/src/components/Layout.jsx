import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/context.js";
import { initials, roleLabel } from "../lib/labels.js";
import Icon from "./Icon.jsx";

const NAV = [
  { section: "Overview", items: [["/", "Dashboard", "dashboard"]] },
  {
    section: "Sales",
    items: [
      ["/tenders", "Tenders", "tenders"],
      ["/quotations", "Quotations", "quotations"],
      ["/orders", "Orders", "orders"],
    ],
  },
  {
    section: "Operations & finance",
    items: [
      ["/stock", "Stock & purchasing", "stock"],
      ["/invoices", "Invoices", "invoices"],
    ],
  },
];

const SECTION_NAMES = { tenders: "Tenders", quotations: "Quotations", orders: "Orders", stock: "Stock & purchasing", invoices: "Invoices" };

function Breadcrumbs() {
  const { pathname } = useLocation();
  const [, section, detail] = pathname.split("/");
  const name = section ? SECTION_NAMES[section] || "Dashboard" : "Dashboard";
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <span className="crumb-root">Workspace</span>
      <span className="sep crumb-root">/</span>
      {detail ? (
        <>
          <Link to={`/${section}`}>{name}</Link>
          <span className="sep">/</span>
          <span className="current">Details</span>
        </>
      ) : (
        <span className="current">{name}</span>
      )}
    </nav>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);
  const today = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className={menuOpen ? "sidebar open" : "sidebar"} aria-label="Main navigation">
        <Link to="/" className="brand" onClick={close}>
          <span className="logo" aria-hidden="true">
            V
          </span>
          VendFlow
        </Link>
        {NAV.map(({ section, items }) => (
          <div key={section}>
            <div className="nav-section">{section}</div>
            {items.map(([to, label, icon]) => (
              <NavLink key={to} to={to} end={to === "/"} className="nav-link" onClick={close}>
                <Icon name={icon} />
                {label}
              </NavLink>
            ))}
          </div>
        ))}
        <div className="workspace-card">
          <span className="ws-icon">
            <Icon name="shield" />
          </span>
          <div>
            <span>{roleLabel(user.role)}</span>
            <small>workspace</small>
          </div>
        </div>
      </aside>
      {menuOpen && <button type="button" className="scrim" aria-label="Close menu" onClick={close} />}

      <div className="workspace">
        <header className="topbar">
          <button type="button" className="secondary menu-btn" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
            <Icon name="menu" />
          </button>
          <Breadcrumbs />
          <div className="topbar-spacer" />
          <span className="today">{today}</span>
          <div className="user-chip">
            <span className="avatar" aria-hidden="true">
              {initials(user.full_name)}
            </span>
            <div className="user-meta">
              <span className="user-name">{user.full_name}</span>
              <span className="user-role">{roleLabel(user.role)}</span>
            </div>
            <button type="button" className="secondary" aria-label="Sign out" onClick={logout}>
              <Icon name="logout" size={16} />
              <span className="btn-label">Sign out</span>
            </button>
          </div>
        </header>
        <main id="main" className="content">
          <Outlet />
        </main>
      </div>
    </>
  );
}

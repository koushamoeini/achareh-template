import React, { useState } from "react";
import { Icon } from "./ui";

export default function Dashboard({
  user,
  title,
  path,
  tabs,
  tab,
  logout,
  children,
}) {
  const active = tabs.find((item) => item.id === tab) || tabs[0];
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => [...name][0])
    .join("");
  async function exit() {
    setLeaving(true);
    setError("");
    try {
      await logout();
    } catch (e) {
      setError(e.message);
    } finally {
      setLeaving(false);
    }
  }
  return (
    <div className="container page-content dashboard">
      <aside className="dashboard-sidebar">
        <div className="dashboard-identity">
          <span className="dashboard-avatar" aria-hidden="true">
            {initials}
          </span>
          <div>
            <strong>{user.name}</strong>
            <small>
              {user.role === "professional" ? "حساب متخصص" : "حساب مشتری"}
            </small>
          </div>
        </div>
        <nav className="dashboard-nav" aria-label="بخش‌های حساب کاربری">
          {tabs.map(({ id, label, icon, disabled }) => (
            <a
              key={id}
              href={disabled ? undefined : `${path}?tab=${id}`}
              aria-disabled={disabled || undefined}
              aria-current={active.id === id ? "page" : undefined}
            >
              <Icon name={icon} size={19} />
              <span>{label}</span>
              <Icon name="ChevronLeft" size={14} />
            </a>
          ))}
        </nav>
        <button
          className="dashboard-logout"
          type="button"
          disabled={leaving}
          onClick={exit}
        >
          <Icon name="LogOut" size={18} /> خروج از حساب
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </aside>
      <section className="dashboard-content" aria-labelledby="dashboard-title">
        <header className="dashboard-heading">
          <div>
            <h1 id="dashboard-title">{title}</h1>
            <p>{active.description}</p>
          </div>
          <span className="dashboard-heading-icon">
            <Icon name={active.icon} size={29} />
          </span>
        </header>
        <div className="dashboard-panel">
          <h2>{active.label}</h2>
          {children(active.id)}
        </div>
      </section>
    </div>
  );
}

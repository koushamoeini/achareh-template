import React, { useState } from "react";
import { Brand, Icon } from "../shared/ui";
import ThemeToggle from "../layout/ThemeToggle";

export default function Dashboard({
  user,
  title,
  path,
  tabs,
  tab,
  logout,
  children,
}) {
  const active =
    tabs.find((item) => item.id === tab && !item.disabled) || tabs[0];
  const flush = ["overview", "requests", "conversations", "wallet"].includes(
    active.id,
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState("");
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((name) => [...name][0])
    .join("");
  const groups =
    user.role === "professional"
      ? [
          [
            "کار و سفارش",
            ["overview", "requests", "conversations", "history", "reviews"],
          ],
          ["پروفایل حرفه‌ای", ["specialties", "details", "documents"]],
          ["مالی", ["wallet"]],
        ]
      : [
          [
            "خدمات من",
            ["overview", "requests", "conversations", "history", "reviews"],
          ],
          ["حساب من", ["details", "addresses"]],
        ];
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
    <div className="dashboard-shell">
      <header className="dashboard-topbar">
        <div className="dashboard-topbar-brand">
          <Brand />
          <span>{title}</span>
        </div>
        <div className="dashboard-topbar-tools">
          <a className="dashboard-site-link" href="/">
            بازگشت به سایت
          </a>
          <ThemeToggle />
          <span className="dashboard-avatar" aria-hidden="true">
            {initials}
          </span>
          <button
            type="button"
            className="icon-button dashboard-menu-toggle"
            aria-label="منوی حساب"
            aria-controls="account-navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <Icon name={menuOpen ? "X" : "Menu"} size={21} />
          </button>
        </div>
      </header>
      <div className="dashboard">
        <aside
          className={`dashboard-sidebar ${menuOpen ? "is-open" : ""}`}
          id="account-navigation"
        >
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
            {groups.map(([label, ids]) => (
              <div className="dashboard-nav-group" key={label}>
                <p>{label}</p>
                {tabs
                  .filter((item) => ids.includes(item.id))
                  .map(({ id, label, icon, disabled }) => (
                    <a
                      key={id}
                      href={disabled ? undefined : `${path}?tab=${id}`}
                      aria-disabled={disabled || undefined}
                      aria-current={active.id === id ? "page" : undefined}
                      onClick={() => setMenuOpen(false)}
                    >
                      <Icon name={icon} size={19} />
                      <span>{label}</span>
                      {disabled && <Icon name="KeyRound" size={14} />}
                    </a>
                  ))}
              </div>
            ))}
          </nav>
          <a className="dashboard-help-link" href="/support">
            <Icon name="Headphones" size={18} />
            پشتیبانی
          </a>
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
        <section
          className="dashboard-content"
          aria-labelledby="dashboard-title"
        >
          <header className="dashboard-heading">
            <span className="dashboard-heading-icon" aria-hidden="true">
              <Icon name={active.icon} size={22} />
            </span>
            <div>
              <h1 id="dashboard-title">
                {active.id === "overview" ? `سلام، ${user.name}` : active.label}
              </h1>
              <p>{active.description}</p>
            </div>
          </header>
          <div
            className={`dashboard-panel ${flush ? "dashboard-panel-flush" : ""}`}
            data-section={active.id}
          >
            {children(active.id)}
          </div>
        </section>
      </div>
    </div>
  );
}

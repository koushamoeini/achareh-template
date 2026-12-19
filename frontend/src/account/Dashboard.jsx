import React, { useState } from "react";
import { Brand, Icon } from "../shared/ui";
import AccountControls from "../layout/AccountControls";
import { SupportDesk } from "../admin/Staff";

const supportTab = {
  id: "support",
  label: "پشتیبانی",
  icon: "Headphones",
  description: "تیکت جدید ثبت کنید یا پاسخ‌های پشتیبانی را ببینید.",
};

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
    tab === "support"
      ? supportTab
      : tabs.find((item) => item.id === tab && !item.disabled) || tabs[0];
  const flush = ["overview", "requests", "conversations", "wallet", "support"].includes(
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
          [
            "پروفایل حرفه‌ای",
            ["profile", "specialties", "details", "documents"],
          ],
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
        <div className="site-header-row dashboard-topbar-inner container">
          <div className="dashboard-topbar-brand">
            <Brand />
            <span>{title}</span>
          </div>
          <div className="dashboard-topbar-tools">
            <a className="dashboard-site-link" href="/">
              بازگشت به سایت
            </a>
            <AccountControls user={user} route={active.id} logout={logout} />
          </div>
        </div>
      </header>
      <div className="dashboard">
        <div className="dashboard-navigation-controls">
          <button
            type="button"
            className="dashboard-menu-toggle"
            aria-label={menuOpen ? "بستن منوی حساب" : "باز کردن منوی حساب"}
            aria-controls="account-navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((value) => !value)}
          >
            <Icon name="Menu" size={18} />
            <span>منوی حساب</span>
            <Icon name="ChevronDown" size={15} />
          </button>
        </div>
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
          <a
            className="dashboard-help-link"
            href="/support"
            aria-current={active.id === "support" ? "page" : undefined}
            onClick={() => setMenuOpen(false)}
          >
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
            {active.id === "support" ? <SupportDesk embedded /> : children(active.id)}
          </div>
        </section>
      </div>
    </div>
  );
}

import React, { useEffect, useId, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { Icon } from "../shared/ui";
import ThemeToggle from "./ThemeToggle";
import "../styles/account-controls.css";

export default function AccountControls({ user, route, logout }) {
  const [open, setOpen] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const container = useRef(null);
  const accountButton = useRef(null);
  const bellButton = useRef(null);
  const id = useId();
  const professional = user.role === "professional";
  const base = professional ? "/professional" : "/account";
  const role = professional ? "متخصص" : "مشتری";
  const initials =
    (user.name || "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => Array.from(part)[0])
      .join("") || "؟";
  const links = [
    ["پیشخوان", "LayoutGrid", base],
    ["پیام‌ها", "MessageCircle", `${base}?tab=conversations`],
    ...(professional ? [["کیف پول", "Wallet", `${base}?tab=wallet`]] : []),
    ["تنظیمات حساب", "Settings2", `${base}?tab=details`],
    ...(user.admin ? [["مدیریت سایت", "LayoutGrid", "/admin"]] : []),
    ...(user.admin || user.support
      ? [["صندوق پشتیبانی", "Headphones", "/admin/support"]]
      : []),
  ];

  async function signOut() {
    setLeaving(true);
    setLogoutError("");
    try {
      await logout();
    } catch {
      setLogoutError("خروج انجام نشد. دوباره تلاش کنید.");
    } finally {
      setLeaving(false);
    }
  }

  useEffect(() => setOpen(null), [route]);
  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!container.current?.contains(event.target)) setOpen(null);
    }
    function escape(event) {
      if (event.key !== "Escape") return;
      setOpen(null);
      (open === "account" ? accountButton : bellButton).current?.focus();
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="header-account-controls" ref={container}>
      <ThemeToggle />
      <button
        ref={bellButton}
        type="button"
        className="account-bell"
        aria-label="اعلان‌ها"
        aria-expanded={open === "notifications"}
        aria-controls={
          open === "notifications" ? `${id}-notifications` : undefined
        }
        onClick={() =>
          setOpen(open === "notifications" ? null : "notifications")
        }
      >
        <Bell size={20} aria-hidden="true" />
      </button>
      {open === "notifications" && (
        <section
          className="account-popover account-notifications"
          id={`${id}-notifications`}
          aria-label="اعلان‌ها"
        >
          <strong>اعلان‌ها</strong>
          <p>هنوز اعلانی ندارید.</p>
        </section>
      )}
      <div className="account-menu-anchor">
        <button
          ref={accountButton}
          type="button"
          className="account-trigger"
          aria-label={`حساب کاربری ${user.name}`}
          aria-expanded={open === "account"}
          aria-controls={open === "account" ? `${id}-account` : undefined}
          onClick={() => setOpen(open === "account" ? null : "account")}
        >
          <span className="account-initials" aria-hidden="true">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="account-portrait" />
            ) : (
              initials
            )}
          </span>
          <span className="account-trigger-label">
            <strong>{user.name}</strong>
            <small>{role}</small>
          </span>
          <Icon name="ChevronDown" size={15} />
        </button>
        {open === "account" && (
          <nav
            className="account-popover"
            id={`${id}-account`}
            aria-label="میانبرهای حساب"
          >
            <ul className="account-popover-links">
              {links.map(([label, icon, href]) => (
                <li key={label}>
                  <a href={href} onClick={() => setOpen(null)}>
                    <Icon name={icon} size={17} />
                    {label}
                  </a>
                </li>
              ))}
            </ul>
            <div className="account-popover-footer">
              <button
                type="button"
                className="account-sign-out"
                disabled={leaving}
                onClick={signOut}
              >
                <Icon name="LogOut" size={17} />
                {leaving ? "در حال خروج…" : "خروج از حساب"}
              </button>
              {logoutError && <p role="alert">{logoutError}</p>}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}

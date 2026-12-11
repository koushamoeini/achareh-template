import React, { useEffect, useState } from "react";
import { useAuth } from "../account/Auth";
import ThemeToggle from "../layout/ThemeToggle";
import { api, digits, navigate } from "../shared/lib";
import { Icon } from "../shared/ui";
import { AdminDesk, SupportDesk } from "./Staff";
import AdminAds from "./AdminAds";
import ServiceManager from "./ServiceManager";
import BlogManager from "./BlogManager";
import { AdminAssignments } from "../orders/OrderHistory";

function StaffLogin() {
  const { setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="account-panel staff-form staff-login"
      onSubmit={async (event) => {
        event.preventDefault();
        const { phone, password } = Object.fromEntries(
          new FormData(event.currentTarget),
        );
        setBusy(true);
        setError("");
        try {
          const { user } = await api("/auth/staff-login", {
            method: "POST",
            body: JSON.stringify({
              phone: digits(phone),
              password,
              role: "customer",
            }),
          });
          setUser(user);
        } catch (failure) {
          setError(failure.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1>ورود کارکنان</h1>
      <label>
        شماره موبایل
        <input
          name="phone"
          type="tel"
          dir="ltr"
          autoComplete="username"
          required
        />
      </label>
      <label>
        رمز عبور
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      <button className="button primary" disabled={busy}>
        ورود
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function Users() {
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const request = new AbortController();
    api(`/admin/users?${new URLSearchParams({ q: query, offset })}`, {
      signal: request.signal,
    })
      .then(setRows)
      .catch((failure) => {
        if (!request.signal.aborted) setError(failure.message);
      });
    return () => request.abort();
  }, [query, offset]);
  return (
    <section className="account-panel staff-form">
      <h1>کاربران</h1>
      <form
        className="staff-search"
        onSubmit={(event) => {
          event.preventDefault();
          const next = new FormData(event.currentTarget).get("q").trim();
          setError("");
          setOffset(0);
          setQuery(next);
        }}
      >
        <label>
          نام یا شماره موبایل
          <input name="q" maxLength={100} />
        </label>
        <button className="button secondary">جستجو</button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!rows && !error && <p role="status">در حال دریافت کاربران…</p>}
      {rows?.length === 0 && <p>کاربری پیدا نشد.</p>}
      {!!rows?.length && (
        <div className="staff-table">
          <table>
            <thead>
              <tr>
                <th>نام</th>
                <th>شماره موبایل</th>
                <th>نوع حساب</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td dir="ltr">{row.phone}</td>
                  <td>{row.role === "professional" ? "متخصص" : "مشتری"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="workspace-actions">
        {offset > 0 && (
          <button
            className="button secondary"
            onClick={() => setOffset(offset - 50)}
          >
            صفحه قبل
          </button>
        )}
        {rows?.length === 50 && (
          <button
            className="button secondary"
            onClick={() => setOffset(offset + 50)}
          >
            صفحه بعد
          </button>
        )}
      </div>
    </section>
  );
}

export default function StaffWorkspace({ route }) {
  const { user, loading, logout } = useAuth();
  const [error, setError] = useState("");
  const [leaving, setLeaving] = useState(false);
  const path = route.split("?")[0];
  const staff = user?.admin || user?.support;
  const inbox = "/admin/support";
  const defaultPath = user?.admin ? "/admin" : inbox;
  useEffect(() => {
    if (
      staff &&
      (!/^\/admin(?:\/|$)/.test(path) || (!user.admin && path !== inbox))
    ) {
      navigate(defaultPath);
    }
  }, [staff, user?.admin, path, defaultPath]);
  const items = user?.admin
    ? [
        ["/admin", "پیشخوان مدیریت", "LayoutGrid"],
        ["/admin/services", "خدمات", "Wrench"],
        ["/admin/blog", "مجله", "FileText"],
        ["/admin/users", "کاربران", "UsersRound"],
        ["/admin/orders", "سفارش‌ها", "ClipboardList"],
        ["/admin/ads", "تبلیغات", "Megaphone"],
        [inbox, "تیکت‌ها", "Headphones"],
      ]
    : [[inbox, "تیکت‌ها", "Headphones"]];
  const active = !user?.admin ? inbox : path;
  const content = {
    "/admin/users": <Users />,
    "/admin/services": <ServiceManager />,
    "/admin/blog": <BlogManager />,
    "/admin/orders": <AdminAssignments />,
    "/admin/ads": <AdminAds />,
    [inbox]: <SupportDesk staff />,
  }[active] || <AdminDesk />;
  return (
    <div className="staff-shell">
      <header className="staff-shell-header">
        <strong>
          خانه‌یار ·{" "}
          {user?.admin ? "مدیریت" : user?.support ? "پشتیبانی" : "پنل کارکنان"}
        </strong>
        <div>
          <ThemeToggle />
          {user && (
            <button
              className="button secondary"
              disabled={leaving}
              onClick={async () => {
                setLeaving(true);
                setError("");
                try {
                  await logout();
                } catch (failure) {
                  setError(failure.message);
                } finally {
                  setLeaving(false);
                }
              }}
            >
              خروج از حساب
            </button>
          )}
        </div>
      </header>
      {error && (
        <p className="container error" role="alert">
          {error}
        </p>
      )}
      <main className={staff ? "staff-shell-grid" : "container staff-entry"}>
        {loading ? (
          <p role="status">در حال بررسی دسترسی…</p>
        ) : !user ? (
          <StaffLogin />
        ) : !staff ? (
          <p role="alert">دسترسی به این پنل برای حساب شما فعال نیست.</p>
        ) : (
          <>
            <nav aria-label="منوی کارکنان" className="staff-sidebar">
              {items.map(([href, label, icon]) => (
                <a
                  key={href}
                  href={href}
                  aria-current={active === href ? "page" : undefined}
                >
                  <Icon name={icon} size={19} /> {label}
                </a>
              ))}
            </nav>
            <div className="staff-shell-content">{content}</div>
          </>
        )}
      </main>
    </div>
  );
}

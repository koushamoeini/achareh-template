import React, { useState } from "react";
import { useAuth } from "./Auth";
import { AddressBook } from "./Location";
import { api, digits, navigate } from "./lib";
import { Breadcrumb, Icon, Loading } from "./ui";
import ProfessionalPanel from "./ProfessionalPanel";
export function safeNext(value) {
  return typeof value === "string" &&
    /^\/(?:booking\/[a-z-]+|orders|admin)(?:\?[^#]*)?$/.test(value)
    ? value
    : "/account";
}
export default function Account({
  params = new URLSearchParams(),
  role = "customer",
  catalog,
}) {
  const {
    user,
    loading,
    error: authError,
    refresh,
    setUser,
    logout,
  } = useAuth();
  const [selectedMode, setMode] = useState("login"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [show, setShow] = useState(false),
    [message, setMessage] = useState(""),
    [changing, setChanging] = useState(false);
  const next = safeNext(params.get("next"));
  const adminLogin = next === "/admin";
  const mode = adminLogin ? "login" : selectedMode;
  const professional = role === "professional";
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    delete data.terms;
    data.phone = digits(data.phone);
    data.role = role;
    try {
      const result = await api(
        `/auth/${mode === "register" ? "register" : "login"}`,
        { method: "POST", body: JSON.stringify(data) },
      );
      setUser(result.user);
      navigate(professional ? "/professional" : next);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function changePassword(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/password", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
      });
      setMessage("رمز عبور تغییر کرد و نشست‌های قبلی بسته شدند.");
      setChanging(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Loading />;
  if (user && (user.role || "customer") !== role)
    return (
      <div className="container page-content account-page">
        <section className="auth-card">
          <h1>
            حساب {user.role === "professional" ? "متخصص" : "مشتری"} فعال است
          </h1>
          <a
            className="button primary"
            href={user.role === "professional" ? "/professional" : "/account"}
          >
            رفتن به پنل حساب
          </a>
          <p>برای ورود با حساب دیگری، ابتدا از این حساب خارج شوید.</p>
          <button
            className="button secondary"
            onClick={async () => {
              try {
                await logout();
              } catch (e) {
                setError(e.message);
              }
            }}
          >
            خروج از حساب
          </button>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </section>
      </div>
    );
  if (user && professional)
    return (
      <div className="container page-content account-page">
        <ProfessionalPanel
          key={user.id}
          catalog={catalog}
          user={user}
          logout={logout}
        />
      </div>
    );
  return (
    <div className="container page-content account-page">
      <Breadcrumb items={[[user ? "حساب من" : "ورود و ثبت‌نام"]]} />
      {user ? (
        <>
          <div className="account-welcome">
            <span className="account-avatar">
              <Icon name="UsersRound" size={30} />
            </span>
            <div>
              <h1>{user.name}، خوش آمدید</h1>
              <p dir="ltr">{user.phone}</p>
            </div>
          </div>
          <div className="account-grid">
            <section className="account-panel">
              <h2>حساب و سفارش‌ها</h2>
              <a className="account-action" href="/orders">
                <Icon name="ClipboardList" /> سفارش‌های من{" "}
                <Icon name="ChevronLeft" size={16} />
              </a>
              <AddressBook />
              <button
                className="account-action"
                onClick={() => {
                  setChanging(!changing);
                  setMessage("");
                  setError("");
                }}
              >
                <Icon name="ShieldCheck" /> تغییر رمز عبور{" "}
                <Icon name="ChevronDown" size={16} />
              </button>
              {changing && (
                <form
                  className="password-change-form"
                  onSubmit={changePassword}
                >
                  <label>
                    رمز فعلی
                    <input
                      name="currentPassword"
                      type="password"
                      autoComplete="current-password"
                      required
                      maxLength={128}
                    />
                  </label>
                  <label>
                    رمز جدید
                    <input
                      name="newPassword"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={10}
                      maxLength={128}
                    />
                  </label>
                  <button className="button primary" disabled={busy}>
                    ذخیره رمز جدید
                  </button>
                </form>
              )}
              <button
                className="account-action account-logout"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await logout();
                    navigate("/account");
                  } catch (e) {
                    setError(e.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Icon name="LogOut" /> خروج از حساب
              </button>
            </section>
            <aside className="account-panel account-note">
              <Icon name="House" size={30} />
              <h2>همه کارهای خانه، یک‌جا</h2>
              <p>
                با حساب خود، سفارش‌ها و نشانی‌هایتان را در دستگاه‌های مختلف
                ببینید.
              </p>
              <a
                href={next !== "/account" ? next : "/services"}
                className="button primary"
              >
                {next !== "/account" ? "ادامه ثبت سفارش" : "انتخاب خدمت"}
                <Icon name="ArrowLeft" size={17} />
              </a>
              <p className="fine-print">
                ورود با شماره موبایل و رمز عبور انجام می‌شود. تأیید شماره با
                پیامک در این نسخه فعال نیست.
              </p>
            </aside>
          </div>
          {message && (
            <p className="account-success" role="status">
              {message}
            </p>
          )}
        </>
      ) : (
        <section className="auth-card">
          <span className="auth-icon">
            <Icon name="House" size={29} />
          </span>
          <h1>
            {adminLogin
              ? "ورود مدیر"
              : professional
                ? mode === "register"
                  ? "ثبت‌نام متخصص"
                  : "ورود متخصص"
                : mode === "register"
                  ? "ساخت حساب خانه‌یار"
                  : "ورود به خانه‌یار"}
          </h1>
          <p>
            {adminLogin
              ? "با حسابی وارد شوید که دسترسی مدیریت سایت دارد."
              : professional
                ? "تخصص‌ها و شهر فعالیت خود را در پنل کاری مدیریت کنید. هر شماره موبایل به یک حساب متصل است."
                : next.startsWith("/booking/")
                  ? "برای ثبت سفارش، ابتدا وارد حساب خود شوید."
                  : "سفارش‌ها و نشانی‌هایتان را در حساب خود نگه دارید."}
          </p>
          {!adminLogin && (
            <>
              <nav className="role-switch" aria-label="نوع حساب">
                <a
                  aria-current={!professional ? "page" : undefined}
                  href="/account"
                >
                  مشتری
                </a>
                <a
                  aria-current={professional ? "page" : undefined}
                  href="/professional"
                >
                  متخصص
                </a>
              </nav>
              <div className="auth-tabs">
                <button
                  className={mode === "login" ? "active" : ""}
                  onClick={() => {
                    setMode("login");
                    setError("");
                  }}
                >
                  ورود
                </button>
                <button
                  className={mode === "register" ? "active" : ""}
                  onClick={() => {
                    setMode("register");
                    setError("");
                  }}
                >
                  ساخت حساب
                </button>
              </div>
            </>
          )}
          <form onSubmit={submit} key={mode}>
            {mode === "register" && (
              <div className="form-group">
                <label htmlFor="account-name">نام و نام خانوادگی</label>
                <input
                  id="account-name"
                  name="name"
                  autoComplete="name"
                  required
                  minLength={3}
                  maxLength={100}
                  placeholder="نام کامل شما"
                />
              </div>
            )}
            <div className="form-group">
              <label htmlFor="account-phone">شماره موبایل</label>
              <input
                id="account-phone"
                name="phone"
                type="tel"
                dir="ltr"
                inputMode="tel"
                autoComplete="username"
                required
                pattern="[0۰٠][9۹٩][0-9۰-۹٠-٩]{9}"
                placeholder="09123456789"
              />
            </div>
            <div className="form-group">
              <label htmlFor="account-password">رمز عبور</label>
              <div className="password-input">
                <input
                  id="account-password"
                  name="password"
                  type={show ? "text" : "password"}
                  dir="auto"
                  autoComplete={
                    mode === "register" ? "new-password" : "current-password"
                  }
                  required
                  minLength={mode === "register" ? 10 : undefined}
                  maxLength={128}
                />
                <button
                  type="button"
                  onClick={() => setShow(!show)}
                  aria-label={show ? "پنهان‌کردن رمز عبور" : "نمایش رمز عبور"}
                >
                  {show ? "پنهان" : "نمایش"}
                </button>
              </div>
              {mode === "register" && (
                <small>
                  حداقل ۱۰ کاراکتر؛ رمز عبور را با کسی به اشتراک نگذارید.
                </small>
              )}
            </div>
            {mode === "register" && (
              <label className="terms-check">
                <input name="terms" type="checkbox" required />
                <span>
                  <a href="/terms" target="_blank" rel="noreferrer">
                    شرایط استفاده و حریم خصوصی
                  </a>{" "}
                  را می‌پذیرم.
                </span>
              </label>
            )}
            <button className="button primary full-width" disabled={busy}>
              {busy
                ? "لطفاً صبر کنید…"
                : mode === "register"
                  ? "ساخت حساب و ادامه"
                  : "ورود و ادامه"}
              <Icon name="ArrowLeft" size={17} />
            </button>
          </form>
          <p className="auth-footnote">
            ورود با رمز عبور است؛ پیامک تأیید در این نسخه فعال نیست.
          </p>
        </section>
      )}
      {(error || authError) && (
        <div className="error error-box" role="alert">
          {error || authError}
          {authError && (
            <button className="text-link" onClick={refresh}>
              تلاش دوباره
            </button>
          )}
        </div>
      )}
    </div>
  );
}

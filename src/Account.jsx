import React, { useState } from "react";
import { useAuth } from "./Auth";
import { AddressBook } from "./Location";
import { api, digits, navigate } from "./lib";
import { Breadcrumb, Icon, Loading } from "./ui";
import ProfessionalPanel from "./ProfessionalPanel";
import WorkWorkspace from "./WorkWorkspace";
function CustomerWorkspace({ catalog, user }) {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <button
        className="account-action"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="ClipboardList" /> درخواست کار و گفتگو{" "}
        <Icon name="ChevronDown" size={16} />
      </button>
      {open && <WorkWorkspace catalog={catalog} user={user} />}
    </section>
  );
}
export function safeNext(value) {
  return typeof value === "string" &&
    /^\/(?:booking\/[a-z-]+|orders|admin(?:\/orders)?)(?:\?[^#]*)?$/.test(value)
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
    smsSandbox,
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
  const [challenge, setChallenge] = useState(null);
  const next = safeNext(params.get("next"));
  const adminLogin = next === "/admin" || next === "/admin/orders";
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
      if (smsSandbox && !challenge) {
        const { phone, nationalId } = data;
        const pending = await api("/auth/sms/sandbox", {
          method: "POST",
          body: JSON.stringify({
            phone,
            nationalId: digits(nationalId),
            role,
            purpose: mode,
          }),
        });
        setChallenge(pending);
        return;
      }
      delete data.nationalId;
      if (smsSandbox) data.challengeId = challenge.challengeId;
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
                <Icon name="ClipboardList" /> تاریخچه سفارش‌های من{" "}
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
                {smsSandbox
                  ? "ورود با رمز عبور و کد پیامک آزمایشی انجام می‌شود."
                  : "ورود با شماره موبایل و رمز عبور انجام می‌شود."}
              </p>
            </aside>
          </div>
          {catalog && (
            <div className="account-panel workspace-section">
              <CustomerWorkspace key={user.id} catalog={catalog} user={user} />
            </div>
          )}
          {message && (
            <p className="account-success" role="status">
              {message}
            </p>
          )}
        </>
      ) : (
        <div className="auth-stage">
          <div className="auth-photo" aria-hidden="true">
            <img
              src={
                professional ? "/images/home-workshop.jpg" : "/images/hero.jpg"
              }
              alt=""
            />
          </div>
          <section className="auth-card auth-form-panel">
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
                    disabled={busy}
                    onClick={() => {
                      setMode("login");
                      setChallenge(null);
                      setError("");
                    }}
                  >
                    ورود
                  </button>
                  <button
                    className={mode === "register" ? "active" : ""}
                    disabled={busy}
                    onClick={() => {
                      setMode("register");
                      setChallenge(null);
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
                  readOnly={!!challenge}
                  required
                  pattern="[0۰٠][9۹٩][0-9۰-۹٠-٩]{9}"
                  placeholder="09123456789"
                />
              </div>
              {smsSandbox && (
                <div className="form-group">
                  <label htmlFor="national-id">کد ملی آزمایشی</label>
                  <input
                    id="national-id"
                    name="nationalId"
                    inputMode="numeric"
                    dir="ltr"
                    autoComplete="off"
                    readOnly={!!challenge}
                    required
                    maxLength={10}
                    pattern="[0-9۰-۹٠-٩]{10}"
                    aria-describedby="national-id-hint"
                  />
                  <small id="national-id-hint">
                    برای تست، فقط این کد نمونه را وارد کنید:{" "}
                    <bdi>0000000019</bdi>
                  </small>
                </div>
              )}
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
              {smsSandbox && challenge && (
                <div className="auth-sms">
                  <div className="auth-sms-inbox" role="status">
                    <span>صندوق پیامک آزمایشی</span>
                    <strong dir="ltr">{challenge.sandboxCode}</strong>
                  </div>
                  <div className="form-group">
                    <label htmlFor="sms-code">کد پیامک</label>
                    <input
                      id="sms-code"
                      name="smsCode"
                      dir="ltr"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      pattern="[0-9۰-۹٠-٩]{6}"
                    />
                  </div>
                  <button
                    className="text-link"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setChallenge(null);
                      setError("");
                    }}
                  >
                    تغییر شماره یا دریافت کد جدید
                  </button>
                </div>
              )}
              {error && (
                <p className="error error-box" role="alert">
                  {error}
                </p>
              )}
              <button className="button primary full-width" disabled={busy}>
                {busy
                  ? "لطفاً صبر کنید…"
                  : smsSandbox && !challenge
                    ? "دریافت کد آزمایشی"
                    : mode === "register"
                      ? "ساخت حساب و ادامه"
                      : "ورود و ادامه"}
                <Icon name="ArrowLeft" size={17} />
              </button>
            </form>
            <p className="auth-footnote">
              {smsSandbox
                ? "سندباکس پیامک: کد در همین صفحه ظاهر می‌شود. پیامک واقعی یا استعلام هویت انجام نمی‌شود."
                : "ورود با شماره موبایل و رمز عبور انجام می‌شود."}
            </p>
          </section>
        </div>
      )}
      {((user && error) || authError) && (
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

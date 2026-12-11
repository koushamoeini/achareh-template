import React, { useState } from "react";
import { useAuth } from "./Auth";
import { api, digits, navigate } from "../shared/lib";
import { Breadcrumb, Icon, Loading } from "../shared/ui";
import ProfessionalPanel from "./ProfessionalPanel";
import CustomerPanel from "./CustomerPanel";
export function safeNext(value) {
  return typeof value === "string" &&
    /^\/(?:account|booking\/[a-z0-9-]+|orders|saved|support|admin(?:\/(?:orders|identity|ads|support))?)(?:\?[^#]*)?$/.test(
      value,
    )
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
    customerSignupSandbox,
    specialistSignupSandbox,
    error: authError,
    refresh,
    setUser,
    logout,
  } = useAuth();
  const [selectedMode, setMode] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [show, setShow] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const next = safeNext(params.get("next"));
  const adminLogin = next?.split("?")[0].split("/")[1] === "admin";
  const mode = adminLogin ? "login" : selectedMode ??
    (params.get("mode") === "register" ? "register" : "login");
  const professional = role === "professional";
  const customerSignup = mode === "register" && !professional;
  const specialistSignup =
    mode === "register" && professional && specialistSignupSandbox;
  const smsConfirmed = Boolean(challenge?.confirmedCode);
  const useSms =
    smsSandbox || (customerSignup && customerSignupSandbox) || specialistSignup;
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    delete data.terms;
    data.phone = digits(data.phone);
    data.role = role;
    try {
      if (useSms && !challenge) {
        const { phone, nationalId } = data;
        const pending = await api("/auth/sms/sandbox", {
          method: "POST",
          body: JSON.stringify({
            phone,
            ...(mode === "login" && { nationalId: digits(nationalId) }),
            role,
            purpose: mode,
          }),
        });
        setChallenge(pending);
        return;
      }
      if (specialistSignup && !smsConfirmed) {
        const smsCode = digits(data.smsCode);
        await api("/auth/sms/confirm-specialist", {
          method: "POST",
          body: JSON.stringify({
            phone: data.phone,
            challengeId: challenge.challengeId,
            smsCode,
          }),
        });
        setChallenge({ ...challenge, confirmedCode: smsCode });
        return;
      }
      if (mode !== "register" || customerSignup || specialistSignup)
        delete data.nationalId;
      else data.nationalId = digits(data.nationalId || "");
      if (useSms) data.challengeId = challenge.challengeId;
      if (useSms)
        data.smsCode = challenge.confirmedCode || digits(data.smsCode);
      const result = await api(
        `/auth/${mode === "register" ? "register" : "login"}`,
        { method: "POST", body: JSON.stringify(data) },
      );
      setUser(result.user);
      const requestReturn =
        params.get("tab") === "requests"
          ? "/account?tab=requests" +
            (params.get("service")
              ? "&service=" + encodeURIComponent(params.get("service"))
              : "")
          : next;
      const conversations = new URLSearchParams({ tab: "conversations" });
      if (params.get("thread"))
        conversations.set("thread", params.get("thread"));
      navigate(
        params.get("tab") === "conversations" && !specialistSignup
          ? `${professional ? "/professional" : "/account"}?${conversations}`
          : professional
            ? specialistSignup
              ? "/professional?tab=documents"
              : "/professional"
            : requestReturn,
      );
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
      <ProfessionalPanel
        key={user.id}
        catalog={catalog}
        user={user}
        logout={logout}
        tab={params.get("tab")}
        requestId={params.get("request")}
        threadId={params.get("thread")}
        startInDocuments={specialistSignupSandbox}
      />
    );
  if (user)
    return (
      <CustomerPanel
        key={user.id}
        user={user}
        catalog={catalog}
        params={params}
        next={next}
        setUser={setUser}
        logout={logout}
      />
    );
  return (
    <div className="container page-content account-page">
      <Breadcrumb items={[["ورود و ثبت‌نام"]]} />
      <div
        className={`auth-stage ${mode === "login" ? "auth-stage-login" : ""}`}
      >
        <div className="auth-photo" aria-hidden="true">
          <img
            src={
              !professional
                ? mode === "register"
                  ? "/images/illustrations/customer-signup-photo.webp"
                  : "/images/illustrations/customer-login-photo.webp"
                : mode === "register"
                  ? "/images/illustrations/specialist-signup-photo.webp"
                  : "/images/illustrations/specialist-login-photo.webp"
            }
            alt=""
            width={768}
            height={1152}
            fetchPriority="high"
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
                <label htmlFor="account-name">نام</label>
                <input
                  id="account-name"
                  name="firstName"
                  autoComplete="given-name"
                  required
                  minLength={2}
                  maxLength={60}
                  placeholder="نام"
                />
                <label htmlFor="account-family">نام خانوادگی</label>
                <input
                  id="account-family"
                  name="lastName"
                  autoComplete="family-name"
                  required
                  minLength={2}
                  maxLength={60}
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
            {((mode === "register" && professional && !specialistSignup) ||
              (mode === "login" && smsSandbox)) && (
              <div className="form-group">
                <label htmlFor="national-id">
                  {mode === "register" ? "کد ملی" : "کد ملی آزمایشی"}
                </label>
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
                  aria-describedby={
                    mode === "login" ? "national-id-hint" : undefined
                  }
                />
                {mode !== "register" && (
                  <small id="national-id-hint">
                    برای تست، فقط این کد نمونه را وارد کنید:{" "}
                    <bdi>0000000019</bdi>
                  </small>
                )}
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
            {specialistSignup && smsConfirmed && (
              <p role="status">شماره موبایل در سندباکس تأیید شد.</p>
            )}
            {useSms && challenge && (
              <div className="auth-sms">
                {!challenge.confirmedCode && (
                  <>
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
                  </>
                )}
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
                : useSms && !challenge
                  ? "دریافت کد آزمایشی"
                  : specialistSignup && !smsConfirmed
                    ? "تأیید کد پیامک"
                    : mode === "register"
                      ? "ساخت حساب و ادامه"
                      : "ورود و ادامه"}
              <Icon name="ArrowLeft" size={17} />
            </button>
          </form>
          <p className="auth-footnote">
            {useSms
              ? "سندباکس پیامک: کد در همین صفحه ظاهر می‌شود. پیامک واقعی یا استعلام هویت انجام نمی‌شود."
              : "ورود با شماره موبایل و رمز عبور انجام می‌شود."}
          </p>
        </section>
      </div>
      {authError && (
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

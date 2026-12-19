import React, { useRef, useState } from "react";
import { useAuth } from "./Auth";
import { api, digits, navigate } from "../shared/lib";
import { Breadcrumb, Icon, Loading } from "../shared/ui";
import ProfessionalPanel from "./ProfessionalPanel";
import CustomerPanel from "./CustomerPanel";
import { siteHref, siteRoute } from "../../../shared/site-routes";
export function safeNext(value) {
  return typeof value === "string" &&
    /^\/(?!\/)[a-z0-9/-]+(?:\?[^#]*)?$/.test(value) &&
    ([
      "panel",
      "request",
      "orders",
      "saved",
      "support",
      "admin",
      "blog",
    ].includes(siteRoute(value).type) ||
      /^\/request\/[a-z0-9-]+\/(?:\?|$)/.test(value))
    ? siteHref(value)
    : "/panel/";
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
  const phoneField = useRef(null);
  const next = safeNext(params.get("next"));
  const adminLogin = next?.split("?")[0].split("/")[1] === "admin";
  const mode = adminLogin
    ? "login"
    : (selectedMode ??
      (params.get("mode") === "register" ? "register" : "login"));
  const professional = role === "professional";
  function authPath(targetMode, targetRole) {
    const query = new URLSearchParams();
    if (targetRole === "professional") query.set("role", targetRole);
    if (params.get("next")) query.set("next", next);
    return `/${targetMode}/${query.size ? `?${query}` : ""}`;
  }
  function switchMode(targetMode) {
    setMode(targetMode);
    setChallenge(null);
    setError("");
    navigate(authPath(targetMode, role));
  }
  const customerSignup = mode === "register" && !professional;
  const specialistSignup =
    mode === "register" && professional && specialistSignupSandbox;
  const smsConfirmed = Boolean(challenge?.confirmedCode);
  const nationalConfirmed = Boolean(challenge?.nationalConfirmed);
  const useSms =
    smsSandbox || (customerSignup && customerSignupSandbox) || specialistSignup;
  const showOwnershipNotice = mode === "register" && professional;
  function changePhone() {
    setChallenge(null);
    setError("");
    phoneField.current?.focus();
    phoneField.current?.select();
  }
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
      if (specialistSignup && !nationalConfirmed) {
        await api("/auth/sms/confirm-national-id", {
          method: "POST",
          body: JSON.stringify({
            phone: data.phone,
            challengeId: challenge.challengeId,
            nationalId: digits(data.nationalId),
          }),
        });
        setChallenge({ ...challenge, nationalConfirmed: true });
        return;
      }
      if (mode !== "register" || customerSignup) delete data.nationalId;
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
      if (siteRoute(next).type === "blog") {
        window.location.assign(next);
        return;
      }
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
                  ? "/images/illustrations/customer-signup-photo-v2.webp"
                  : "/images/illustrations/customer-login-photo-v2.webp"
                : mode === "register"
                  ? "/images/illustrations/specialist-signup-photo-v2.webp"
                  : "/images/illustrations/specialist-login-photo-v2.webp"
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
                  ? "ساخت حساب همه فن حریف"
                  : "ورود به همه فن حریف"}
          </h1>
          <p>
            {adminLogin
              ? "با حسابی وارد شوید که دسترسی مدیریت سایت دارد."
              : professional
                ? "تخصص‌های خود را در پنل کاری مدیریت کنید. هر شماره موبایل به یک حساب متصل است."
                : next.startsWith("/booking/")
                  ? "برای ثبت سفارش، ابتدا وارد حساب خود شوید."
                  : "سفارش‌ها و نشانی‌هایتان را در حساب خود نگه دارید."}
          </p>
          {!adminLogin && (
            <>
              <nav className="role-switch" aria-label="نوع حساب">
                <a
                  aria-current={!professional ? "page" : undefined}
                  href={authPath(mode, "customer")}
                >
                  مشتری
                </a>
                <a
                  aria-current={professional ? "page" : undefined}
                  href={authPath(mode, "professional")}
                >
                  متخصص
                </a>
              </nav>
              <div className="auth-tabs">
                <button
                  className={mode === "login" ? "active" : ""}
                  disabled={busy}
                  onClick={() => switchMode("login")}
                >
                  ورود
                </button>
                <button
                  className={mode === "register" ? "active" : ""}
                  disabled={busy}
                  onClick={() => switchMode("register")}
                >
                  ساخت حساب
                </button>
              </div>
            </>
          )}
          <form onSubmit={submit} key={mode}>
            {showOwnershipNotice && (
              <div className="auth-ownership-notice" id="auth-ownership-notice">
                <Icon name="ShieldCheck" size={20} />
                <div>
                  <strong>سیم‌کارت باید به نام خودتان باشد</strong>
                  <span>کد ملی و شماره موبایل باید متعلق به یک نفر باشند.</span>
                </div>
              </div>
            )}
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
                ref={phoneField}
                name="phone"
                type="tel"
                dir="ltr"
                inputMode="tel"
                autoComplete="username"
                readOnly={!!challenge}
                className={
                  specialistSignup && challenge
                    ? "auth-phone-locked"
                    : undefined
                }
                aria-describedby={
                  showOwnershipNotice ? "auth-ownership-notice" : undefined
                }
                required
                pattern="[0۰٠][9۹٩][0-9۰-۹٠-٩]{9}"
                placeholder="09123456789"
              />
              {specialistSignup && challenge && (
                <div className="auth-phone-actions">
                  {smsConfirmed && (
                    <span role="status">
                      <Icon name="CheckCircle2" size={15} /> شماره تأیید شد
                    </span>
                  )}
                  <button
                    type="button"
                    className="button secondary"
                    onClick={changePhone}
                    disabled={busy}
                  >
                    <Icon name="ArrowRight" size={15} /> بازگشت و تغییر شماره
                  </button>
                </div>
              )}
            </div>
            {((mode === "register" &&
              professional &&
              (!specialistSignup || smsConfirmed)) ||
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
                  readOnly={mode === "login" ? !!challenge : nationalConfirmed}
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
                {specialistSignup && (
                  <small>
                    کد ملی خودتان را وارد کنید. بین استعلام‌ها ۳۰ ثانیه فاصله و
                    برای هر شماره حداکثر ۳ تلاش در ۲۴ ساعت وجود دارد.
                    {nationalConfirmed && " کد ملی در سندباکس تأیید شد."}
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
            {useSms && challenge && (!specialistSignup || !smsConfirmed) && (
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
                {!specialistSignup && (
                  <button
                    className="text-link"
                    type="button"
                    disabled={busy}
                    onClick={changePhone}
                  >
                    تغییر شماره یا دریافت کد جدید
                  </button>
                )}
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
                    : specialistSignup && !nationalConfirmed
                      ? "استعلام آزمایشی کد ملی"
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

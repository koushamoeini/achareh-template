import React, { useEffect, useState } from "react";
import { api, fa, money } from "../shared/lib";
import { Icon } from "../shared/ui";

const states = {
  open: "منتظر پیشنهاد",
  awaiting_acceptance: "منتظر توافق",
  hired: "در حال انجام",
  awaiting_confirmation: "منتظر تأیید پایان کار",
  completed: "تکمیل شده",
  cancelled: "لغو شده",
};
export default function DashboardOverview({ user }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  const pro = user.role === "professional",
    path = pro ? "/professional" : "/account";
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    api("/dashboard", { signal: controller.signal })
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [user.id, attempt]);
  if (error)
    return (
      <div role="alert">
        <p className="error">{error}</p>
        <button
          className="button secondary"
          onClick={() => setAttempt((a) => a + 1)}
        >
          تلاش دوباره
        </button>
      </div>
    );
  if (!data) return <p role="status">در حال دریافت خلاصه حساب…</p>;
  const locked = pro && !data.documentsReady;
  const metrics = [
    [
      pro ? "کارهای مناسب تخصص شما" : "درخواست‌های باز",
      data.open,
      "ClipboardList",
    ],
    ["کارهای در جریان", data.current, "PackageCheck"],
    ["کارهای تکمیل‌شده", data.completed, "CheckCircle2"],
    ["گفتگوهای شما", data.conversations, "MessageCircle"],
  ];
  return (
    <div className="dashboard-overview">
      {locked && (
        <section className="dashboard-onboarding">
          <Icon name="IdCard" size={28} />
          <div>
            <h2>یک قدم تا شروع فعالیت</h2>
            <p>
              تصویر کارت ملی و شناسنامه را بارگذاری کنید. سپس تخصص‌هایتان را
              انتخاب کنید.
            </p>
          </div>
          <a className="button primary" href={`${path}?tab=documents`}>
            بارگذاری مدارک
          </a>
        </section>
      )}
      <div className="dashboard-metrics">
        {metrics.map(([label, value, icon]) => (
          <a
            key={label}
            className="dashboard-metric"
            href={`${path}?tab=${locked ? "documents" : icon === "MessageCircle" ? "conversations" : "requests"}`}
          >
            <span className="dashboard-metric-icon">
              <Icon name={icon} size={23} />
            </span>
            <div>
              <span>{label}</span>
              <strong>{fa(value)}</strong>
            </div>
          </a>
        ))}
      </div>
      <div className="dashboard-overview-grid">
        <section className="dashboard-activity">
          <div className="dashboard-section-title">
            <h2>آخرین درخواست‌ها</h2>
            {data.recent.length > 0 && (
              <a href={`${path}?tab=requests`}>مشاهده همه</a>
            )}
          </div>
          {data.recent.length === 0 ? (
            <div className="dashboard-empty-state">
              <span>
                <Icon name={pro ? "BriefcaseBusiness" : "Search"} size={30} />
              </span>
              <h3>
                {pro
                  ? "کار بعدی شما از اینجا شروع می‌شود"
                  : "هنوز درخواستی ثبت نکرده‌اید"}
              </h3>
              <p>
                {pro
                  ? "تخصص و شهر فعالیتتان را مشخص کنید تا درخواست‌های مرتبط را ببینید و با مشتری‌ها گفتگو کنید."
                  : "خدمت مورد نیازتان را انتخاب کنید، مشکل را توضیح دهید و با متخصص‌ها گفتگو کنید."}
              </p>
              <a
                className="button primary"
                href={`${path}?tab=${locked ? "documents" : "requests"}`}
              >
                {locked
                  ? "تکمیل مدارک"
                  : pro
                    ? "دیدن کارهای در انتظار"
                    : "ثبت اولین درخواست"}
              </a>
            </div>
          ) : (
            <ul className="dashboard-recent-list">
              {data.recent.map((w) => (
                <li key={w.id}>
                  <a href={`${path}?tab=requests`}>
                    <strong>{w.title}</strong>
                    <small>
                      {w.city} ·{" "}
                      {new Date(w.created).toLocaleDateString("fa-IR", {
                        timeZone: "Asia/Tehran",
                      })}
                    </small>
                  </a>
                  <span className="dashboard-status">
                    {states[w.status] || w.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="dashboard-quick-panel">
          <h2>دسترسی سریع</h2>
          {pro ? (
            <>
              <div className="dashboard-wallet-summary">
                <Icon name="Wallet" size={25} />
                <span>موجودی آزمایشی کیف پول</span>
                <strong>{money(data.balance)}</strong>
                <a
                  className="button secondary"
                  href={`${path}?tab=${locked ? "documents" : "wallet"}`}
                >
                  مدیریت کیف پول
                </a>
              </div>
              <a
                className="dashboard-quick-link"
                href={`${path}?tab=${locked ? "documents" : "specialties"}`}
              >
                <Icon name="Wrench" size={19} />
                <span>
                  تخصص‌های من <small>{fa(data.specialties)} تخصص ثبت‌شده</small>
                </span>
              </a>
            </>
          ) : (
            <>
              <a
                className="dashboard-quick-link"
                href={`${path}?tab=addresses`}
              >
                <Icon name="MapPin" size={21} />
                <span>
                  نشانی‌های من<small>افزودن و ویرایش نشانی</small>
                </span>
              </a>
              <a className="dashboard-quick-link" href="/services">
                <Icon name="LayoutGrid" size={21} />
                <span>
                  خدمات خانه‌یار<small>پیدا کردن خدمت مورد نیاز</small>
                </span>
              </a>
            </>
          )}
          <a className="dashboard-quick-link" href={`${path}?tab=details`}>
            <Icon name="UsersRound" size={20} />
            <span>
              مشخصات حساب<small>ویرایش اطلاعات شخصی</small>
            </span>
          </a>
        </aside>
      </div>
    </div>
  );
}

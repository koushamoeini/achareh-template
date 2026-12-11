import React, { useState } from "react";
import Dashboard from "./Dashboard";
import DashboardOverview from "./DashboardOverview";
import { AddressBook } from "../location/Location";
import { api } from "../shared/lib";
import Orders from "../orders/Orders";
import WorkWorkspace from "../work/WorkWorkspace";
import ServiceHistory from "../work/ServiceHistory";

const tabs = [
  {
    id: "overview",
    label: "پیشخوان",
    icon: "LayoutGrid",
    group: "خدمات من",
    description: "خلاصه درخواست‌ها و گفتگوهای شما",
  },
  {
    id: "details",
    label: "مشخصات حساب",
    icon: "UsersRound",
    description: "نام و اطلاعات حساب خود را مدیریت کنید.",
  },
  {
    id: "addresses",
    label: "نشانی‌های من",
    icon: "MapPin",
    description: "نشانی‌های ذخیره‌شده برای سفارش‌ها را مدیریت کنید.",
  },
  {
    id: "requests",
    label: "درخواست‌های من",
    icon: "ClipboardList",
    description: "درخواست جدید ثبت کنید یا وضعیت درخواست‌های قبلی را ببینید.",
  },
  {
    id: "conversations",
    label: "گفتگوها",
    icon: "MessageCircle",
    description: "پیام‌های خود با متخصص‌ها را ببینید.",
  },
  {
    id: "history",
    label: "سوابق سفارش‌ها",
    icon: "ClipboardList",
    description: "سفارش‌ها، رسیدها و وضعیت پرداخت را ببینید.",
  },
];

export function PasswordForm() {
  return (
    <section className="account-password-section">
      <h2>تغییر رمز عبور</h2>
      <AccountForm security />
    </section>
  );
}

function AccountForm({ user, setUser, security }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (security) {
        await api("/auth/password", {
          method: "POST",
          body: JSON.stringify(values),
        });
        form.reset();
        setNotice("رمز عبور تغییر کرد و نشست‌های قبلی بسته شدند.");
      } else {
        const result = await api("/auth/profile", {
          method: "PUT",
          body: JSON.stringify(values),
        });
        setUser(result.user);
        setNotice("مشخصات حساب ذخیره شد.");
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="workspace-form dashboard-form-group" onSubmit={submit}>
      {security ? (
        <>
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
        </>
      ) : (
        <div className="workspace-pair">
          <label>
            نام و نام خانوادگی
            <input
              name="name"
              autoComplete="name"
              minLength={3}
              maxLength={100}
              required
              defaultValue={user.name}
            />
          </label>
          <label>
            شماره موبایل حساب
            <input dir="ltr" value={user.phone || ""} readOnly />
          </label>
        </div>
      )}
      <button className="button primary" disabled={busy}>
        {busy ? "در حال ذخیره…" : security ? "ذخیره رمز جدید" : "ذخیره مشخصات"}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="account-success" role="status">
          {notice}
        </p>
      )}
    </form>
  );
}

export default function CustomerPanel({
  user,
  catalog,
  params,
  next,
  setUser,
  logout,
}) {
  return (
    <Dashboard
      user={user}
      title="حساب من"
      path="/account"
      tabs={tabs}
      tab={params.get("tab") === "security" ? "details" : params.get("tab")}
      logout={logout}
    >
      {(view) => {
        if (view === "overview") return <DashboardOverview user={user} />;
        if (view === "addresses") return <AddressBook />;
        if (view === "conversations")
          return (
            <WorkWorkspace
              key="conversations"
              view="conversations"
              threadId={params.get("thread")}
              user={user}
            />
          );
        if (view === "requests")
          return (
            catalog && (
              <WorkWorkspace
                key="requests"
                view="requests"
                catalog={catalog}
                user={user}
                initialService={params.get("service")}
              />
            )
          );
        if (view === "history") return (
          <div className="history-stack">
            <ServiceHistory />
            <section><h2>سوابق خرید و رزرو</h2><Orders params={params} embedded /></section>
          </div>
        );
        return (
          <>
            <AccountForm key={view} user={user} setUser={setUser} />
            <PasswordForm />
            {next !== "/account" && (
              <a className="text-link dashboard-continue" href={next}>
                ادامه به صفحه درخواستی
              </a>
            )}
          </>
        );
      }}
    </Dashboard>
  );
}

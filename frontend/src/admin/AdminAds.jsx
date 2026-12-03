import React, { useEffect, useState } from "react";
import { useAuth } from "../account/Auth";
import { api } from "../shared/lib";
import { Loading } from "../shared/ui";
import { SponsorCard } from "./SponsoredAds";

const blank = {
  sponsor: "",
  title: "",
  message: "",
  url: "",
  cta: "اطلاعات بیشتر",
  placement: "banner",
  enabled: false,
  starts_at: null,
  ends_at: null,
};
const placementLabels = {
  banner: "بنر صفحه اصلی",
  popup: "بنر قابل‌بستن صفحه اصلی",
};
const fields = [
  ["sponsor", "نام شرکت", 80],
  ["title", "عنوان تبلیغ", 100],
  ["message", "متن تبلیغ", 240],
  ["url", "لینک مقصد HTTPS", 1000],
  ["cta", "متن دکمه", 35],
];
function asLocalDate(timestamp) {
  if (timestamp === null) return "";
  const date = new Date(timestamp);
  return new Date(timestamp - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function CampaignEditor({ campaigns, setCampaigns, reload }) {
  const [draft, setDraft] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState(false);
  function edit(campaign) {
    setDraft(campaign);
    setError("");
    setNotice("");
    setPreview(false);
  }
  function field(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
    setNotice("");
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await api(
        draft.id ? `/admin/ads/${draft.id}` : "/admin/ads",
        {
          method: draft.id ? "PUT" : "POST",
          body: JSON.stringify({ ...draft, enabled: !!draft.enabled }),
        },
      );
      setCampaigns((rows) => [
        saved,
        ...rows.filter((row) => row.id !== saved.id),
      ]);
      setDraft(saved);
      setNotice("تبلیغ ذخیره شد.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function deleteCampaign() {
    if (!window.confirm("این تبلیغ حذف شود؟")) return;
    setBusy(true);
    setError("");
    try {
      await api(`/admin/ads/${draft.id}`, { method: "DELETE" });
      setCampaigns((rows) => rows.filter((row) => row.id !== draft.id));
      edit(blank);
      setNotice("تبلیغ حذف شد.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ad-admin-layout">
      <aside className="account-panel ad-admin-list">
        <h2>تبلیغ‌ها</h2>
        <button
          type="button"
          className="button secondary"
          onClick={() => edit(blank)}
          disabled={busy}
        >
          تبلیغ جدید
        </button>
        {campaigns.length ? (
          <ul>
            {campaigns.map((campaign) => (
              <li key={campaign.id}>
                <button
                  type="button"
                  aria-pressed={draft.id === campaign.id}
                  disabled={busy}
                  onClick={() => edit(campaign)}
                >
                  <strong>{campaign.title}</strong>
                  <small>
                    {placementLabels[campaign.placement]} ·{" "}
                    {campaign.enabled ? "فعال" : "خاموش"}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>هنوز تبلیغی ثبت نشده است.</p>
        )}
        <button
          type="button"
          className="text-link"
          onClick={reload}
          disabled={busy}
        >
          به‌روزرسانی فهرست
        </button>
      </aside>
      <section className="account-panel ad-admin-form">
        <h2>{draft.id ? "ویرایش تبلیغ" : "تبلیغ جدید"}</h2>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            {fields.map(([key, label, max]) => (
              <div className="form-group" key={key}>
                <label htmlFor={`ad-${key}`}>{label}</label>
                {key === "message" ? (
                  <textarea
                    id={`ad-${key}`}
                    rows={3}
                    required
                    maxLength={max}
                    value={draft[key]}
                    onChange={(e) => field(key, e.target.value)}
                  />
                ) : (
                  <input
                    id={`ad-${key}`}
                    required
                    maxLength={max}
                    value={draft[key]}
                    type={key === "url" ? "url" : "text"}
                    dir={key === "url" ? "ltr" : undefined}
                    onChange={(e) => field(key, e.target.value)}
                  />
                )}
              </div>
            ))}
            <div className="form-group">
              <label htmlFor="ad-placement">جایگاه نمایش</label>
              <select
                id="ad-placement"
                value={draft.placement}
                onChange={(e) => field("placement", e.target.value)}
              >
                {Object.entries(placementLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <p className="muted">
              زمان‌ها بر اساس ساعت دستگاه شما هستند. خالی گذاشتن زمان یعنی بدون
              محدودیت.
            </p>
            <div className="ad-admin-dates">
              {[
                ["starts_at", "شروع نمایش"],
                ["ends_at", "پایان نمایش"],
              ].map(([key, label]) => (
                <div className="form-group" key={key}>
                  <label htmlFor={key}>{label}</label>
                  <input
                    id={key}
                    type="datetime-local"
                    value={asLocalDate(draft[key])}
                    onChange={(e) =>
                      field(
                        key,
                        e.target.value ? Date.parse(e.target.value) : null,
                      )
                    }
                  />
                </div>
              ))}
            </div>
            <label className="terms-check">
              <input
                type="checkbox"
                checked={!!draft.enabled}
                onChange={(e) => field("enabled", e.target.checked)}
              />{" "}
              نمایش فعال
            </label>
            <div className="ad-admin-actions">
              <button className="button primary">
                {busy ? "در حال ذخیره…" : "ذخیره تبلیغ"}
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => setPreview(!preview)}
              >
                {preview ? "بستن پیش‌نمایش" : "پیش‌نمایش"}
              </button>
              {draft.id && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={deleteCampaign}
                >
                  حذف تبلیغ
                </button>
              )}
            </div>
          </fieldset>
        </form>
        {notice && (
          <p className="account-success" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="error error-box" role="alert">
            {error}
          </p>
        )}
        {preview && <SponsorCard campaign={draft} preview />}
      </section>
    </div>
  );
}

export default function AdminAds() {
  const { user, loading, error: authError, refresh } = useAuth();
  const [snapshot, setSnapshot] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const adminId = user?.admin ? user.id : null;
  useEffect(() => {
    if (!adminId) return;
    const controller = new AbortController();
    api("/admin/ads", { signal: controller.signal })
      .then((campaigns) => {
        if (!controller.signal.aborted)
          setSnapshot({ adminId, attempt, campaigns });
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setSnapshot({ adminId, attempt, error: e.message });
      });
    return () => controller.abort();
  }, [adminId, attempt]);
  const current =
    snapshot?.adminId === adminId && snapshot?.attempt === attempt
      ? snapshot
      : null;
  return (
    <div className="container page-content ad-admin">
      <h1>مدیریت تبلیغات</h1>
      {user?.admin && (
        <a className="text-link" href="/admin/orders">
          ارجاع سفارش‌ها
        </a>
      )}
      {loading ? (
        <Loading />
      ) : authError ? (
        <p role="alert">
          {authError}{" "}
          <button className="text-link" onClick={refresh}>
            تلاش دوباره
          </button>
        </p>
      ) : !user ? (
        <a className="button primary" href="/account?next=%2Fadmin">
          ورود مدیر
        </a>
      ) : !adminId ? (
        <p role="status">حساب شما دسترسی مدیریت ندارد.</p>
      ) : !current ? (
        <Loading />
      ) : current.error ? (
        <p role="alert">
          {current.error}{" "}
          <button className="text-link" onClick={() => setAttempt(attempt + 1)}>
            تلاش دوباره
          </button>
        </p>
      ) : (
        <CampaignEditor
          key={adminId}
          campaigns={current.campaigns}
          setCampaigns={(fn) =>
            setSnapshot((previous) => ({
              ...previous,
              campaigns: fn(previous.campaigns),
            }))
          }
          reload={() => setAttempt(attempt + 1)}
        />
      )}
    </div>
  );
}

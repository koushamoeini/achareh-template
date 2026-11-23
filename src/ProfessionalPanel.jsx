import React, { useEffect, useState } from "react";
import { api, fa, normalize } from "./lib";
import { Icon } from "./ui";
import { matchesCategory } from "../shared/service-routes";
import { SpecialistDetails } from "./SpecialistProfile";
import WorkWorkspace, { SpecialistCard } from "./WorkWorkspace";

export default function ProfessionalPanel({ catalog, user, logout }) {
  const [profile, setProfile] = useState({
    city: catalog.cities[0],
    specialties: [],
    accepting: false,
  });
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setReady(false);
    setError("");
    api("/professional/profile", { signal: controller.signal })
      .then(({ profile: saved }) => {
        if (controller.signal.aborted) return;
        if (saved) setProfile(saved);
        setReady(true);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);
  const visible = catalog.services.filter(
    (s) =>
      matchesCategory(s, category) &&
      normalize(s.name).includes(normalize(query)),
  );
  const selected = catalog.services.filter((s) =>
    profile.specialties.includes(s.id),
  );
  function update(changes) {
    setProfile((current) => ({ ...current, ...changes }));
    setMessage("");
  }
  function toggle(id) {
    const has = profile.specialties.includes(id);
    update({
      specialties: has
        ? profile.specialties.filter((value) => value !== id)
        : [...profile.specialties, id],
    });
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await api("/professional/profile", {
        method: "PUT",
        body: JSON.stringify(profile),
      });
      setProfile(result.profile);
      setMessage("پروفایل کاری ذخیره شد.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="professional-panel">
      <div className="account-welcome">
        <span className="account-avatar">
          <Icon name="Wrench" size={27} />
        </span>
        <div>
          <h1>پنل متخصص</h1>
          <p>{user.name}</p>
        </div>
      </div>
      <div className="account-grid">
        <section className="account-panel">
          <h2>پروفایل کاری</h2>
          {loading ? (
            <p role="status">در حال دریافت پروفایل…</p>
          ) : ready ? (
            <form onSubmit={submit}>
              <fieldset disabled={busy}>
                <div className="form-group">
                  <label htmlFor="work-city">شهر فعالیت</label>
                  <select
                    id="work-city"
                    value={profile.city}
                    onChange={(e) => update({ city: e.target.value })}
                  >
                    {catalog.cities.map((city) => (
                      <option key={city}>{city}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="work-search">جست‌وجوی تخصص</label>
                  <input
                    id="work-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="work-category">دسته تخصص</label>
                  <select
                    id="work-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    <option value="all">همه خدمات</option>
                    {catalog.categories
                      .filter((group) => group.id !== "all")
                      .map((group) => (
                        <optgroup key={group.id} label={group.name}>
                          <option value={group.id}>
                            همه خدمات {group.name}
                          </option>
                          {group.subcategories
                            ?.filter((sub) => sub.count > 0)
                            .map((sub) => (
                              <option key={sub.id} value={sub.id}>
                                {sub.name}
                              </option>
                            ))}
                        </optgroup>
                      ))}
                  </select>
                </div>
                <p id="work-count" className="muted">
                  {fa(profile.specialties.length)} از ۲۰ تخصص انتخاب شده
                </p>
                <div
                  className="professional-specialties"
                  role="group"
                  aria-label="تخصص‌های کاری"
                  aria-describedby="work-count"
                  tabIndex={0}
                >
                  {visible.length ? (
                    visible.map((s) => (
                      <label key={s.id}>
                        <input
                          type="checkbox"
                          checked={profile.specialties.includes(s.id)}
                          disabled={
                            profile.specialties.length >= 20 &&
                            !profile.specialties.includes(s.id)
                          }
                          onChange={() => toggle(s.id)}
                        />
                        {s.name}
                      </label>
                    ))
                  ) : (
                    <p>تخصصی پیدا نشد.</p>
                  )}
                </div>
                {selected.length > 0 && (
                  <ul className="professional-selection">
                    {selected.map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => toggle(s.id)}
                          aria-label={`حذف ${s.name}`}
                        >
                          {s.name}
                          <Icon name="X" size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <label className="professional-availability">
                  <input
                    type="checkbox"
                    checked={profile.accepting}
                    onChange={(e) => update({ accepting: e.target.checked })}
                  />{" "}
                  برای پذیرش کار آماده‌ام
                </label>
              </fieldset>
              <button
                className="button primary"
                disabled={busy || !selected.length}
              >
                {busy ? "در حال ذخیره…" : "ذخیره پروفایل"}
              </button>
            </form>
          ) : (
            <button
              className="button secondary"
              onClick={() => setAttempt(attempt + 1)}
            >
              تلاش دوباره
            </button>
          )}
          {message && (
            <p className="account-success" role="status">
              {message}
            </p>
          )}
          {error && (
            <p className="error error-box" role="alert">
              {error}
            </p>
          )}
        </section>
        <aside className="account-panel account-note">
          <h2>درخواست‌های کاری</h2>
          <p>
            سفارش‌های ارجاع‌شده و ارجاع‌های پایان‌یافته در سوابق کارها ثبت
            می‌شوند.
          </p>
          <a className="account-action" href="/orders">
            <Icon name="ClipboardList" /> سوابق کارهای من{" "}
            <Icon name="ChevronLeft" size={16} />
          </a>
          <button
            className="button secondary"
            disabled={busy}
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
        </aside>
      </div>
      <div className="account-panel workspace-section">
        <div className="workspace-actions" aria-label="بخش‌های پنل متخصص">
          {[
            ["details", "مشخصات، مدارک و تعرفه‌ها"],
            ["work", "درخواست‌های مشتریان و گفتگو"],
            ["reviews", "نمایش پروفایل و نظرات"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-expanded={view === id}
              className={`button ${view === id ? "primary" : "secondary"}`}
              onClick={() => setView(view === id ? "" : id)}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "details" && <SpecialistDetails specialties={selected} />}
        {view === "work" && <WorkWorkspace catalog={catalog} user={user} />}
        {view === "reviews" && <SpecialistCard id={user.id} />}
      </div>
    </section>
  );
}

import { cityDistricts } from "../../../shared/districts";
import React, { useEffect, useState } from "react";
import { api, fa, normalize } from "../shared/lib";
import { Icon } from "../shared/ui";
import { matchesCategory } from "../../../shared/service-routes";
import { SpecialistDetails } from "../work/SpecialistProfile";
import WorkWorkspace, { ShowcaseEditor, SpecialistCard } from "../work/WorkWorkspace";
import ServiceHistory from "../work/ServiceHistory";
import Dashboard from "./Dashboard";
import DashboardOverview from "./DashboardOverview";
import SpecialistWallet from "../work/SpecialistWallet";
import { ProfessionalOrders } from "../orders/OrderHistory";
import { PasswordForm } from "./CustomerPanel";

const tabs = [
  {
    id: "overview",
    label: "پیشخوان",
    icon: "LayoutGrid",
    group: "فضای کاری",
    description: "خلاصه فعالیت و کارهای شما",
  },
  {
    id: "wallet",
    label: "کیف پول",
    icon: "Wallet",
    group: "حساب من",
    description: "موجودی و تراکنش‌های آزمایشی کیف پول",
  },
  {
    id: "specialties",
    label: "پروفایل کاری",
    icon: "BriefcaseBusiness",
    description: "تخصص‌ها و شهر فعالیت خود را مدیریت کنید.",
  },
  {
    id: "details",
    label: "مشخصات فردی",
    icon: "UsersRound",
    description: "نام، کد ملی، سابقه کاری و معرفی خود را به‌روز کنید.",
  },
  {
    id: "documents",
    label: "مدارک هویتی",
    icon: "IdCard",
    description: "کارت ملی و شناسنامه را برای فعال شدن دسترسی بارگذاری کنید.",
  },
  {
    id: "requests",
    label: "درخواست‌های مرتبط",
    icon: "ClipboardList",
    description: "درخواست‌های متناسب با تخصص و محدوده کاری‌تان را ببینید.",
  },
  {
    id: "conversations",
    label: "گفتگوها",
    icon: "MessageCircle",
    description: "گفتگوهای خود با مشتریان را پیگیری کنید.",
  },
  {
    id: "history",
    label: "سوابق کارها",
    icon: "ClipboardList",
    description: "ارجاع‌های فعال و قبلی خود را مرور کنید.",
  },
  {
    id: "reviews",
    label: "نظرات مشتریان",
    icon: "Star",
    description: "نمای پروفایل، امتیاز و نظر مشتریان را ببینید.",
  },
];

export default function ProfessionalPanel({
  catalog,
  user,
  logout,
  tab,
  startInDocuments,
  requestId,
  threadId,
}) {
  const [profile, setProfile] = useState({
    city: catalog.cities[0],
    specialties: [],
    areas: [],
    accepting: true,
  });
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [savedSpecialties, setSavedSpecialties] = useState([]);
  const [verification, setVerification] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setReady(false);
    setError("");
    api("/professional/profile", { signal: controller.signal })
      .then(({ profile: saved, verification: state }) => {
        if (controller.signal.aborted) return;
        if (saved) {
          setProfile({ ...saved, areas: saved.areas || [] });
          setSavedSpecialties(saved.specialties);
        }
        setReady(true);
        setVerification(state || "incomplete");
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
      setSavedSpecialties(result.profile.specialties);
      setMessage("پروفایل کاری ذخیره شد.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dashboard
      user={user}
      title="پنل متخصص"
      path="/professional"
      tabs={tabs.map((item) => ({
        ...item,
        disabled:
          !["received", "approved"].includes(verification) &&
          !["overview", "details", "documents"].includes(item.id),
      }))}
      tab={
        verification !== null &&
        !["received", "approved"].includes(verification) &&
        ((startInDocuments && !tab) ||
          ![undefined, null, "overview", "details", "documents", "support"].includes(tab))
          ? "documents"
          : tab
      }
      logout={logout}
    >
      {(view) => {
        if (verification === null)
          return <p role="status">در حال دریافت وضعیت حساب…</p>;
        if (view === "overview") return <DashboardOverview user={user} />;
        if (view === "wallet") return <SpecialistWallet />;
        if (["details", "documents"].includes(view))
          return (
            <>
              <SpecialistDetails
                onUpdated={() => setAttempt((value) => value + 1)}
                key={view}
                view={view}
                specialties={catalog.services.filter((s) =>
                  savedSpecialties.includes(s.id),
                )}
                loadingSpecialties={loading}
                user={user}
              />
              {view === "details" && <PasswordForm />}
            </>
          );
        if (view === "requests" || view === "conversations")
          return (
            <WorkWorkspace
              key={view}
              view={view}
              threadId={threadId}
              catalog={catalog}
              user={user}
              requestId={requestId}
            />
          );
        if (view === "history")
          return (
            <div className="history-stack">
              <ServiceHistory />
              <section><h2>سوابق سفارش‌های ارجاعی</h2><ProfessionalOrders userId={user.id} embedded /></section>
            </div>
          );
        if (view === "reviews") return <SpecialistCard id={user.id} />;
        return (
          <div className="dashboard-specialties">
            {loading ? (
              <p role="status">در حال دریافت پروفایل…</p>
            ) : ready ? (
              <form className="workspace-form" onSubmit={submit}>
                <fieldset disabled={busy}>
                  <div className="work-preferences">
                    <div className="work-coverage-heading">
                      <span className="work-coverage-icon" aria-hidden="true">
                        <Icon name="MapPin" size={21} />
                      </span>
                      <div>
                        <h3>محدوده فعالیت</h3>
                        <p>
                          شهر و مناطقی که در آن‌ها کار می‌کنید را انتخاب کنید.
                        </p>
                      </div>
                    </div>
                    <div className="work-field">
                      <label htmlFor="work-city">شهر فعالیت</label>
                      <select
                        id="work-city"
                        value={profile.city}
                        onChange={(e) =>
                          update({ city: e.target.value, areas: [] })
                        }
                      >
                        {catalog.cities.map((city) => (
                          <option key={city}>{city}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="work-field work-area-selection">
                    <div className="work-area-heading">
                      <div>
                        <strong>مناطق فعالیت در {profile.city}</strong>
                        <p>
                          درخواست‌های مرتبط با مناطق انتخاب‌شده را دریافت
                          می‌کنید.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="work-area-toggle"
                        onClick={() => {
                          const areas = cityDistricts[profile.city] || [];
                          update({
                            areas:
                              profile.areas?.length === areas.length
                                ? []
                                : [...areas],
                          });
                        }}
                      >
                        {profile.areas?.length ===
                        (cityDistricts[profile.city] || []).length
                          ? "حذف انتخاب‌ها"
                          : "انتخاب همه"}
                      </button>
                    </div>
                    <div className="work-area-options">
                      {(cityDistricts[profile.city] || []).map((area) => (
                        <label key={area}>
                          <input
                            type="checkbox"
                            checked={(profile.areas || []).includes(area)}
                            onChange={(e) =>
                              update({
                                areas: e.target.checked
                                  ? [...(profile.areas || []), area]
                                  : (profile.areas || []).filter(
                                      (value) => value !== area,
                                    ),
                              })
                            }
                          />
                          <span className="work-area-check" aria-hidden="true">
                            <Icon name="Check" size={13} />
                          </span>
                          <span>{area}</span>
                        </label>
                      ))}
                    </div>
                    {!(profile.areas || []).length && (
                      <small>
                        حداقل یک منطقه انتخاب کنید تا درخواست دریافت کنید.
                      </small>
                    )}
                  </div>
                  <div className="work-specialties-heading">
                    <div>
                      <h3>تخصص‌های من</h3>
                      <p>خدماتی که می‌توانید انجام دهید را انتخاب کنید.</p>
                    </div>
                    <span>
                      {fa(profile.specialties.length)} از ۲۰ انتخاب شده
                    </span>
                  </div>
                  <div className="work-picker">
                    <section
                      className="work-browser"
                      aria-label="جست‌وجو و انتخاب تخصص"
                    >
                      <div className="work-filters">
                        <div className="work-field">
                          <label htmlFor="work-search">جست‌وجوی تخصص</label>
                          <div className="work-search">
                            <input
                              id="work-search"
                              type="search"
                              value={query}
                              placeholder="مثلاً طراحی سایت"
                              onChange={(e) => {
                                setQuery(e.target.value);
                              }}
                            />
                            <Icon name="Search" size={17} />
                          </div>
                        </div>
                        <div className="work-field">
                          <label htmlFor="work-category">دسته تخصص</label>
                          <select
                            id="work-category"
                            value={category}
                            onChange={(e) => {
                              setCategory(e.target.value);
                            }}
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
                      </div>
                      <div
                        className="work-results"
                        role="group"
                        aria-label="تخصص‌های کاری"
                        aria-describedby="work-count"
                        tabIndex={0}
                      >
                        {visible.length ? (
                          visible.map((s) => (
                            <label key={s.id} className="work-result">
                              <input
                                type="checkbox"
                                checked={profile.specialties.includes(s.id)}
                                disabled={
                                  profile.specialties.length >= 20 &&
                                  !profile.specialties.includes(s.id)
                                }
                                onChange={() => toggle(s.id)}
                              />
                              <span>{s.name}</span>
                              <Icon
                                name={
                                  profile.specialties.includes(s.id)
                                    ? "Check"
                                    : "Plus"
                                }
                                size={17}
                              />
                            </label>
                          ))
                        ) : (
                          <p>تخصصی پیدا نشد.</p>
                        )}
                      </div>
                    </section>
                    <aside className="work-selection">
                      <h3>تخصص‌های انتخاب‌شده</h3>
                      <p id="work-count" className="muted" aria-live="polite">
                        {fa(profile.specialties.length)} از ۲۰ تخصص
                      </p>
                      {selected.length === 0 && (
                        <p className="muted">
                          از فهرست، تخصص‌های خود را اضافه کنید.
                        </p>
                      )}
                      {selected.length > 0 && (
                        <ul>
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
                    </aside>
                  </div>
                </fieldset>
                <button
                  className="button primary"
                  disabled={
                    busy || !selected.length || !(profile.areas || []).length
                  }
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
            {ready && <ShowcaseEditor user={user} />}
          </div>
        );
      }}
    </Dashboard>
  );
}

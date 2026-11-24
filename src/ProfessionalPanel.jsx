import React, { useEffect, useState } from "react";
import { api, fa, normalize } from "./lib";
import { Icon } from "./ui";
import { matchesCategory } from "../shared/service-routes";
import { SpecialistDetails } from "./SpecialistProfile";
import WorkWorkspace, { SpecialistCard } from "./WorkWorkspace";
import Dashboard from "./Dashboard";
import { ProfessionalOrders } from "./OrderHistory";
import SpecialtyExam from "./SpecialtyExam";

const tabs = [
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
    description: "مدارک را بارگذاری کنید و نتیجه بررسی را ببینید.",
  },
  {
    id: "rates",
    label: "تعرفه خدمات",
    icon: "Wallet",
    description: "برای تخصص‌های ثبت‌شده، قیمت پیشنهادی تعیین کنید.",
  },
  {
    id: "requests",
    label: "درخواست‌ها و گفتگو",
    icon: "MessageCircle",
    description: "درخواست‌های مشتریان را پیدا کنید و پاسخ دهید.",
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
const resultBatch = 6;

export default function ProfessionalPanel({ catalog, user, logout, tab }) {
  const [profile, setProfile] = useState({
    city: catalog.cities[0],
    specialties: [],
    accepting: true,
  });
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [resultLimit, setResultLimit] = useState(resultBatch);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [savedSpecialties, setSavedSpecialties] = useState([]);
  const [requiredExams, setRequiredExams] = useState([]);
  const [examService, setExamService] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setReady(false);
    setError("");
    api("/professional/profile", { signal: controller.signal })
      .then(({ profile: saved, exams = [] }) => {
        if (controller.signal.aborted) return;
        if (saved) {
          setProfile(saved);
          setSavedSpecialties(saved.specialties);
        }
        setReady(true);
        setRequiredExams(exams);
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
    if (!has && requiredExams.includes(id)) {
      setExamService(id);
      return;
    }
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
      tabs={tabs}
      tab={tab}
      logout={logout}
    >
      {(view) => {
        if (["details", "documents", "rates"].includes(view))
          return (
            <SpecialistDetails
              key={view}
              view={view}
              specialties={catalog.services.filter((s) =>
                savedSpecialties.includes(s.id),
              )}
              loadingSpecialties={loading}
            />
          );
        if (view === "requests")
          return <WorkWorkspace catalog={catalog} user={user} />;
        if (view === "history")
          return <ProfessionalOrders userId={user.id} embedded />;
        if (view === "reviews") return <SpecialistCard id={user.id} />;
        return (
          <div className="dashboard-specialties">
            {examService && (
              <SpecialtyExam
                key={examService}
                service={examService}
                onClose={() => setExamService(null)}
                onPassed={(id) => {
                  setRequiredExams((old) =>
                    old.filter((value) => value !== id),
                  );
                  setProfile((old) => ({
                    ...old,
                    specialties:
                      old.specialties.includes(id) ||
                      old.specialties.length >= 20
                        ? old.specialties
                        : [...old.specialties, id],
                  }));
                }}
              />
            )}
            {loading ? (
              <p role="status">در حال دریافت پروفایل…</p>
            ) : ready ? (
              <form className="workspace-form" onSubmit={submit}>
                <fieldset disabled={busy}>
                  <div className="work-preferences">
                    <div className="work-field">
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
                                setResultLimit(resultBatch);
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
                              setResultLimit(resultBatch);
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
                      >
                        {visible.length ? (
                          visible.slice(0, resultLimit).map((s) => (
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
                              <span>
                                {s.name}
                                {requiredExams.includes(s.id) && (
                                  <small className="work-exam-required">
                                    نیازمند آزمون تخصصی
                                  </small>
                                )}
                              </span>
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
                      {visible.length > resultLimit && (
                        <button
                          type="button"
                          className="text-link work-more"
                          onClick={() =>
                            setResultLimit(resultLimit + resultBatch)
                          }
                        >
                          نمایش تخصص‌های بیشتر{" "}
                          <Icon name="ChevronDown" size={16} />
                        </button>
                      )}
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
          </div>
        );
      }}
    </Dashboard>
  );
}

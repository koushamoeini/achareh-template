import React, { useEffect, useState } from "react";
import { api, fa, normalize } from "../shared/lib";
import { Icon } from "../shared/ui";
import { matchesCategory } from "../../../shared/service-routes";
import { SpecialistDetails } from "../work/SpecialistProfile";
import PublicProfileSettings from "../work/PublicProfileSettings";
import WorkWorkspace, {
  ShowcaseEditor,
  SpecialistCard,
} from "../work/WorkWorkspace";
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
    id: "profile",
    label: "پروفایل کاری",
    icon: "BriefcaseBusiness",
    description:
      "خودتان را معرفی کنید و ببینید مشتری‌ها چه اطلاعاتی از شما می‌بینند.",
  },
  {
    id: "specialties",
    label: "تخصص‌ها",
    icon: "MapPin",
    description: "خدماتی را که انجام می‌دهید انتخاب کنید.",
  },
  {
    id: "details",
    label: "مشخصات فردی",
    icon: "BriefcaseBusiness",
    description: "اطلاعات هویتی و رمز عبور حساب را مدیریت کنید.",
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
    description: "درخواست‌های متناسب با تخصص شما در تهران را ببینید.",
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
    specialties: [],
    accepting: true,
  });
  const [category, setCategory] = useState("all");
  const [subcategory, setSubcategory] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [hasCoverage, setHasCoverage] = useState(false);
  const [previewVersion, setPreviewVersion] = useState(0);
  const refreshPreview = () => setPreviewVersion((value) => value + 1);
  const [verification, setVerification] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setReady(false);
    setError("");
    api("/professional/profile", { signal: controller.signal })
      .then(({ profile: saved, verification: state }) => {
        if (controller.signal.aborted) return;
        setHasCoverage(Boolean(saved));
        if (saved) {
          setProfile({ specialties: saved.specialties, accepting: saved.accepting });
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
  const search = normalize(query);
  const activeCategory = catalog.categories?.find(({ id }) => id === category);
  const subcategories = (activeCategory?.subcategories || []).filter(
    ({ count }) => count > 0,
  );
  const browsing =
    Boolean(search) ||
    (category !== "all" &&
      (subcategory !== "all" || subcategories.length === 0));
  const visible =
    tab === "specialties" && browsing
      ? catalog.services.filter((service) =>
          search
            ? normalize(service.name).includes(search)
            : matchesCategory(service, category) &&
              matchesCategory(service, subcategory),
        )
      : [];
  const specialtyGroups = new Map();
  for (const service of visible) {
    if (!specialtyGroups.has(service.category))
      specialtyGroups.set(service.category, new Map());
    const subgroups = specialtyGroups.get(service.category);
    if (!subgroups.has(service.subcategory))
      subgroups.set(service.subcategory, []);
    subgroups.get(service.subcategory).push(service);
  }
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
      setProfile({ specialties: result.profile.specialties, accepting: result.profile.accepting });
      setHasCoverage(true);
      setMessage("تخصص‌ها ذخیره شدند.");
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
          !["overview", "profile", "details", "documents"].includes(item.id),
      }))}
      tab={
        verification !== null &&
        !["received", "approved"].includes(verification) &&
        ((startInDocuments && !tab) ||
          ![
            undefined,
            null,
            "overview",
            "profile",
            "details",
            "documents",
            "support",
          ].includes(tab))
          ? "documents"
          : tab
      }
      logout={logout}
    >
      {(view) => {
        if (verification === null && error)
          return (
            <div role="alert">
              <p className="error">{error}</p>
              <button
                className="button secondary"
                onClick={() => setAttempt(attempt + 1)}
              >
                تلاش دوباره
              </button>
            </div>
          );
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
              <section>
                <h2>سوابق سفارش‌های ارجاعی</h2>
                <ProfessionalOrders userId={user.id} embedded />
              </section>
            </div>
          );
        const preview = hasCoverage ? (
          <SpecialistCard key={previewVersion} id={user.id} />
        ) : (
          <div className="workspace-tile">
            <p>
              برای نمایش پروفایل به مشتری‌ها، ابتدا تخصص‌هایتان را ثبت کنید.
            </p>
            <a className="text-link" href="/professional?tab=specialties">
              انتخاب تخصص‌ها <Icon name="ChevronLeft" size={16} />
            </a>
          </div>
        );
        if (view === "reviews") return preview;
        if (view === "profile")
          return (
            <div className="specialist-work-profile">
              <div className="specialist-profile-editors">
                <SpecialistDetails view="profile" onUpdated={refreshPreview} />
                <ShowcaseEditor user={user} onUpdated={refreshPreview} />
                {ready && <PublicProfileSettings />}
              </div>
              <section
                className="specialist-preview"
                aria-label="پیش‌نمایش مشتری"
              >
                <h2>نمای پروفایل برای مشتری</h2>
                {preview}
              </section>
            </div>
          );
        return (
          <div className="dashboard-specialties">
            {loading ? (
              <p role="status">در حال دریافت تخصص‌ها…</p>
            ) : ready ? (
              <form className="workspace-form" onSubmit={submit}>
                <fieldset disabled={busy}>
                  <div className="work-specialties-heading">
                    <div>
                      <h3>تخصص‌های من</h3>
                      <p>
                        خدمت‌هایی را انتخاب کنید که می‌خواهید برایشان درخواست
                        دریافت کنید.
                      </p>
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
                              placeholder="مثلاً تعمیر یخچال"
                              onChange={(e) => setQuery(e.target.value)}
                            />
                            <Icon name="Search" size={17} />
                          </div>
                        </div>
                        {!search && (
                          <div className="work-browse-fields">
                            <p>یا از دسته‌بندی خدمات انتخاب کنید</p>
                            <div className="work-field">
                              <label htmlFor="work-category">دسته خدمات</label>
                              <select
                                id="work-category"
                                value={category}
                                onChange={(e) => {
                                  setCategory(e.target.value);
                                  setSubcategory("all");
                                }}
                              >
                                <option value="all" disabled>
                                  انتخاب دسته
                                </option>
                                {catalog.categories
                                  .filter((group) => group.id !== "all")
                                  .map((group) => (
                                    <option key={group.id} value={group.id}>
                                      {group.name}
                                    </option>
                                  ))}
                              </select>
                            </div>
                            {category !== "all" && subcategories.length > 0 && (
                              <div className="work-field">
                                <label htmlFor="work-subcategory">
                                  زیردسته خدمات
                                </label>
                                <select
                                  id="work-subcategory"
                                  value={subcategory}
                                  onChange={(e) =>
                                    setSubcategory(e.target.value)
                                  }
                                >
                                  <option value="all" disabled>
                                    انتخاب زیردسته
                                  </option>
                                  {subcategories.map((sub) => (
                                    <option key={sub.id} value={sub.id}>
                                      {sub.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <div
                        className="work-results"
                        role="group"
                        aria-label="تخصص‌های کاری"
                        aria-describedby="work-count"
                        tabIndex={0}
                      >
                        {visible.length ? (
                          Array.from(
                            specialtyGroups,
                            ([groupId, subgroups]) => {
                              const group = catalog.categories.find(
                                ({ id }) => id === groupId,
                              );
                              return (
                                <section
                                  className="work-result-group"
                                  key={groupId}
                                >
                                  <h4>{group?.name || groupId}</h4>
                                  {Array.from(
                                    subgroups,
                                    ([subId, services]) => {
                                      const sub = group?.subcategories?.find(
                                        ({ id }) => id === subId,
                                      );
                                      return (
                                        <div
                                          className="work-result-subgroup"
                                          key={subId}
                                        >
                                          {sub && <h5>{sub.name}</h5>}
                                          {services.map((s) => (
                                            <label
                                              key={s.id}
                                              className="work-result"
                                            >
                                              <input
                                                type="checkbox"
                                                checked={profile.specialties.includes(
                                                  s.id,
                                                )}
                                                disabled={
                                                  profile.specialties.length >=
                                                    20 &&
                                                  !profile.specialties.includes(
                                                    s.id,
                                                  )
                                                }
                                                onChange={() => toggle(s.id)}
                                              />
                                              <span
                                                className="work-result-check"
                                                aria-hidden="true"
                                              >
                                                {profile.specialties.includes(
                                                  s.id,
                                                ) && (
                                                  <Icon
                                                    name="Check"
                                                    size={13}
                                                  />
                                                )}
                                              </span>
                                              <span>{s.name}</span>
                                              <span
                                                className="work-result-action"
                                                aria-hidden="true"
                                              >
                                                {profile.specialties.includes(
                                                  s.id,
                                                )
                                                  ? "انتخاب شد"
                                                  : "افزودن"}
                                              </span>
                                            </label>
                                          ))}
                                        </div>
                                      );
                                    },
                                  )}
                                </section>
                              );
                            },
                          )
                        ) : (
                          <p>
                            {browsing
                              ? "خدمتی پیدا نشد. عبارت دیگری جست‌وجو کنید."
                              : category === "all"
                                ? "نام خدمت را جست‌وجو کنید یا یک دسته را انتخاب کنید."
                                : "یک زیردسته انتخاب کنید تا خدمات آن را ببینید."}
                          </p>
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
                    busy || !selected.length
                  }
                >
                  {busy ? "در حال ذخیره…" : "ذخیره تخصص‌ها"}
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

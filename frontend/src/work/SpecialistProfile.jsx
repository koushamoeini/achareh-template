import React, { useEffect, useState } from "react";
import { api, digits } from "../shared/lib";
import { Icon } from "../shared/ui";
import IdentityRecording from "./IdentityRecording";
import { useAuth } from "../account/Auth";

const docTypes = [
  ["national-card", "عکس کارت ملی"],
  ["birth-certificate", "عکس شناسنامه"],
  ["portrait", "عکس پرسنلی"],
];
const states = {
  incomplete: "اطلاعات و مدارک ناقص",
  received: "مدارک دریافت شد؛ دسترسی حساب فعال است",
  approved: "مدارک دریافت شد؛ دسترسی حساب فعال است",
  rejected: "مدارک نیاز به اصلاح دارند",
  submitted: "در انتظار بررسی پشتیبانی",
};
async function documentData(file) {
  if (
    !["image/jpeg", "image/png"].includes(file.type) ||
    file.size > 20_000_000
  )
    throw new Error(
      "یک تصویر JPG یا PNG با حجم حداکثر ۲۰ مگابایت انتخاب کنید.",
    );
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("خواندن تصویر ممکن نشد.");
  });
  try {
    const scale = Math.min(1, 2100 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.88, 0.78, 0.68, 0.58]) {
      const encoded = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      if (encoded && encoded.length <= 866_664) return encoded;
    }
    throw new Error(
      "حجم تصویر زیاد است. تصویر روشن‌تری با کادر نزدیک‌تر انتخاب کنید.",
    );
  } finally {
    bitmap.close();
  }
}

export function SpecialistDetails({ view, onUpdated, user }) {
  const { user: account, setUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState("");
  useEffect(() => {
    if (
      profile?.avatarUrl &&
      account &&
      account.avatarUrl !== profile.avatarUrl
    )
      setUser({ ...account, avatarUrl: profile.avatarUrl });
  }, [profile?.avatarUrl, account, setUser]);
  useEffect(() => {
    const controller = new AbortController();
    api("/professional/details", { signal: controller.signal })
      .then(setProfile)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, []);
  async function run(action, message) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(message);
      onUpdated?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function save(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const submitted = Object.fromEntries(new FormData(form));
    run(async () => {
      setProfile(
        await api("/professional/details", {
          method: "PUT",
          body: JSON.stringify({
            firstName: submitted.firstName ?? profile.firstName,
            lastName: submitted.lastName ?? profile.lastName,
            bio: submitted.bio ?? profile.bio,
            experience: Number(profile.experience ?? 0),
            nationalId: digits(submitted.nationalId || ""),
          }),
        }),
      );
      if (form.elements.nationalId) form.elements.nationalId.value = "";
    }, "اطلاعات پروفایل ذخیره شد.");
  }
  function upload(kind, input) {
    const file = input.files?.[0];
    if (!file) return;
    setUploading(kind);
    run(async () => {
      const data = await documentData(file);
      setProfile(
        await api(`/professional/documents/${kind}`, {
          method: "PUT",
          body: JSON.stringify({ data }),
        }),
      );
    }, "تصویر ذخیره شد.").finally(() => {
      input.value = "";
      setUploading("");
    });
  }
  const locked = ["submitted", "approved"].includes(profile?.verification);
  return (
    <div className="workspace-section dashboard-form-group">
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!profile ? (
        !error && <p>در حال دریافت پروفایل…</p>
      ) : (
        <>
          {view === "profile" && (
            <>
              <section className="specialist-profile-intro">
                <span className="work-coverage-icon" aria-hidden="true">
                  <Icon name="Eye" size={21} />
                </span>
                <div>
                  <h2>پروفایل شما برای مشتری‌ها</h2>
                  <p>خودتان و خدماتتان را به مشتری‌ها معرفی کنید.</p>
                </div>
              </section>
              <form className="workspace-form" onSubmit={save}>
                {profile.firstName && profile.lastName ? (
                  <label>
                    نام و نام خانوادگی
                    <input
                      value={`${profile.firstName} ${profile.lastName}`}
                      readOnly
                    />
                  </label>
                ) : (
                  <div className="workspace-pair">
                    <label>
                      نام
                      <input
                        name="firstName"
                        autoComplete="given-name"
                        defaultValue={profile.firstName}
                        minLength={2}
                        maxLength={60}
                        required
                      />
                    </label>
                    <label>
                      نام خانوادگی
                      <input
                        name="lastName"
                        autoComplete="family-name"
                        defaultValue={profile.lastName}
                        minLength={2}
                        maxLength={60}
                        required
                      />
                    </label>
                  </div>
                )}
                <div className="work-field">
                  <label htmlFor="specialist-bio">درباره من</label>
                  <textarea
                    id="specialist-bio"
                    name="bio"
                    defaultValue={profile.bio}
                    maxLength={1200}
                    rows={5}
                    aria-describedby="specialist-bio-limit"
                    placeholder="تخصص، تجربه و شیوه کاری خود را برای مشتری‌ها توضیح دهید."
                  />
                  <small id="specialist-bio-limit">حداکثر ۱۲۰۰ نویسه</small>
                </div>
                <button className="button primary" disabled={busy}>
                  {busy ? "در حال ذخیره…" : "ذخیره پروفایل کاری"}
                </button>
              </form>
            </>
          )}
          {view === "details" && (
            <form className="workspace-form" onSubmit={save}>
              <h2>اطلاعات شخصی و هویتی</h2>
              <p>مشخصات عمومی خود را در بخش «پروفایل کاری» مدیریت کنید.</p>
              <label>
                شماره موبایل حساب
                <input dir="ltr" value={user?.phone || ""} readOnly />
              </label>
              {profile.uploadsAvailable && !profile.shahkarSandbox && (
                <label>
                  کد ملی
                  <input
                    name="nationalId"
                    autoComplete="off"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder={
                      profile.hasNationalId
                        ? "برای تغییر، دوباره وارد کنید"
                        : "۱۰ رقم"
                    }
                  />
                </label>
              )}
              <button className="button primary" disabled={busy}>
                {busy ? "در حال ذخیره…" : "ذخیره کد ملی"}
              </button>
            </form>
          )}
          {view === "documents" && (
            <section className="dashboard-documents">
              <div className="dashboard-document-status">
                <Icon name="ShieldCheck" size={21} />
                <strong>{states[profile.verification]}</strong>
              </div>
              <p>
                پس از ارسال پرونده، پشتیبانی آن را بررسی می‌کند. امکانات کاری
                حساب تازه پس از تأیید فعال می‌شوند.
              </p>
              {profile.reviewNote && (
                <p className="error">توضیح پشتیبانی: {profile.reviewNote}</p>
              )}
              <button
                type="button"
                className="text-link"
                disabled={busy}
                onClick={() =>
                  run(
                    async () => setProfile(await api("/professional/details")),
                    "وضعیت مدارک به‌روز شد.",
                  )
                }
              >
                به‌روزرسانی وضعیت مدارک
              </button>
              {!profile.uploadsAvailable ? (
                <p>بارگذاری مدارک هنوز فعال نشده است.</p>
              ) : (
                <>
                  <p>
                    کارت ملی و شناسنامه را کامل، خوانا و بدون انعکاس نور عکس
                    بگیرید. عکس پرسنلی باید واضح، روبه‌رو و فقط شامل خودتان
                    باشد. عکس پرسنلی پس از تأیید در پروفایل نمایش داده می‌شود و
                    برای همه قابل مشاهده است. سه مدرک دیگر فقط به کارکنان بخش
                    بررسی نشان داده می‌شوند.
                  </p>
                  {!profile.hasNationalId && profile.shahkarSandbox && (
                    <form
                      className="workspace-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const nationalId = digits(
                          new FormData(event.currentTarget).get("nationalId"),
                        );
                        run(
                          async () =>
                            setProfile(
                              await api("/professional/shahkar-sandbox", {
                                method: "POST",
                                body: JSON.stringify({ nationalId }),
                              }),
                            ),
                          "مطابقت کد ملی با موبایل در سندباکس تأیید شد.",
                        );
                      }}
                    >
                      <label>
                        کد ملی
                        <input
                          name="nationalId"
                          dir="ltr"
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={10}
                          required
                          pattern="[0-9۰-۹٠-٩]{10}"
                        />
                      </label>
                      <small>
                        کد ملی ۱۰ رقمی خودتان را وارد کنید. استعلام در حال حاضر
                        آزمایشی است.
                      </small>
                      <button className="button primary" disabled={busy}>
                        تأیید کد ملی آزمایشی
                      </button>
                    </form>
                  )}
                  {profile.hasNationalId && profile.shahkarSandbox && (
                    <p>کد ملی ثبت شده است.</p>
                  )}
                  {!profile.hasNationalId && !profile.shahkarSandbox && (
                    <p>
                      <a className="text-link" href="/professional?tab=details">
                        ابتدا کد ملی را در مشخصات فردی ثبت کنید{" "}
                        <Icon name="ChevronLeft" size={15} />
                      </a>
                    </p>
                  )}
                  <div className="dashboard-document-grid">
                    {docTypes.map(([key, label]) => (
                      <label className="dashboard-document-card" key={key}>
                        <span className="dashboard-document-icon">
                          <Icon
                            name={
                              key === "national-card" ? "IdCard" : "FileText"
                            }
                            size={23}
                          />
                        </span>
                        <strong>{label}</strong>
                        <span className="dashboard-document-label">
                          {locked
                            ? "ثبت شد"
                            : profile.documents.includes(key)
                              ? "دریافت شد"
                              : "هنوز بارگذاری نشده"}
                        </span>
                        <span className="dashboard-document-upload">
                          <Icon name="Upload" size={17} />{" "}
                          {profile.documents.includes(key)
                            ? "جایگزینی تصویر"
                            : "انتخاب تصویر"}
                        </span>
                        {uploading === key && (
                          <span
                            className="action-progress"
                            role="status"
                            aria-live="polite"
                          >
                            <span>در حال آماده‌سازی و بارگذاری تصویر…</span>
                            <progress aria-label={`بارگذاری ${label}`} />
                          </span>
                        )}
                        <input
                          type="file"
                          aria-label={label}
                          accept="image/jpeg,image/png"
                          disabled={busy || locked || !profile.hasNationalId}
                          onChange={(e) => upload(key, e.currentTarget)}
                        />
                      </label>
                    ))}
                  </div>
                  {!locked && (
                    <>
                      <IdentityRecording
                        disabled={busy || !profile.hasNationalId}
                        saved={profile.documents.includes("video")}
                        onSaved={setProfile}
                      />
                      <button
                        type="button"
                        className="button primary"
                        disabled={
                          busy ||
                          ![...docTypes.map(([kind]) => kind), "video"].every(
                            (kind) => profile.documents.includes(kind),
                          )
                        }
                        onClick={() =>
                          run(
                            async () =>
                              setProfile(
                                await api("/professional/identity/submit", {
                                  method: "POST",
                                  body: "{}",
                                }),
                              ),
                            "پرونده برای بررسی ارسال شد.",
                          )
                        }
                      >
                        ارسال پرونده برای بررسی
                      </button>
                    </>
                  )}
                </>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

export function ServicePicker({
  services,
  categories = [],
  initialService = "",
}) {
  const initial = services.find((s) => s.id === initialService);
  const [group, setGroup] = useState(initial?.category || "");
  const [subgroup, setSubgroup] = useState(initial?.subcategory || "");
  const [id, setId] = useState(initial?.id || "");
  const selectedGroup = categories.find((c) => c.id === group);
  const results = services.filter(
    (s) => s.category === group && s.subcategory === subgroup,
  );
  return (
    <>
      <label>
        گروه خدمات
        <select
          aria-label="گروه خدمات"
          value={group}
          required
          onChange={(e) => {
            setGroup(e.target.value);
            setSubgroup("");
            setId("");
          }}
        >
          <option value="">انتخاب گروه</option>
          {categories
            .filter((c) => c.id !== "all")
            .map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        زیرگروه خدمات
        <select
          aria-label="زیرگروه خدمات"
          value={subgroup}
          required
          disabled={!group}
          onChange={(e) => {
            setSubgroup(e.target.value);
            setId("");
          }}
        >
          <option value="">انتخاب زیرگروه</option>
          {(selectedGroup?.subcategories || [])
            .filter((s) => s.count > 0)
            .map((s) => (
              <option value={s.id} key={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        خدمت
        <select
          name="service"
          required
          value={id}
          disabled={!subgroup}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">انتخاب خدمت</option>
          {results.map((s) => (
            <option value={s.id} key={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

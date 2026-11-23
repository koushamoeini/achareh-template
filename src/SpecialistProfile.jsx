import React, { useEffect, useState } from "react";
import { api, digits, money, normalize } from "./lib";

const docTypes = [
  ["national-card", "عکس کارت ملی"],
  ["birth-certificate", "عکس شناسنامه"],
];
const states = {
  incomplete: "اطلاعات و مدارک ناقص",
  pending: "در انتظار بررسی مدارک",
  approved: "مدارک تأیید شده",
  rejected: "مدارک نیاز به اصلاح دارند",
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

export function SpecialistDetails({ specialties }) {
  const [profile, setProfile] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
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
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function save(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    run(async () => {
      setProfile(
        await api("/professional/details", {
          method: "PUT",
          body: JSON.stringify({
            ...values,
            experience: Number(digits(values.experience)),
            nationalId: digits(values.nationalId || ""),
          }),
        }),
      );
      if (form.elements.nationalId) form.elements.nationalId.value = "";
    }, "اطلاعات پروفایل ذخیره شد.");
  }
  function upload(kind, input) {
    const file = input.files?.[0];
    if (!file) return;
    run(async () => {
      const data = await documentData(file);
      setProfile(
        await api(`/professional/documents/${kind}`, {
          method: "PUT",
          body: JSON.stringify({ data }),
        }),
      );
      input.value = "";
    }, "تصویر ذخیره شد.");
  }
  function rate(e) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const raw = digits(String(values.get("price")).trim());
    run(async () => {
      if (raw && !/^\d+$/.test(raw))
        throw new Error("تعرفه را به تومان و با عدد وارد کنید.");
      const rates = await api("/professional/rates", {
        method: "PUT",
        body: JSON.stringify({
          service: values.get("service"),
          price: raw ? Number(raw) : null,
        }),
      });
      setProfile((old) => ({ ...old, rates }));
    }, "تعرفه به‌روز شد.");
  }
  return (
    <div className="workspace-section">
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
          <form className="workspace-form" onSubmit={save}>
            <div className="workspace-pair">
              <label>
                نام
                <input
                  name="firstName"
                  autoComplete="given-name"
                  defaultValue={profile.firstName}
                  required
                  minLength={2}
                  maxLength={60}
                />
              </label>
              <label>
                نام خانوادگی
                <input
                  name="lastName"
                  autoComplete="family-name"
                  defaultValue={profile.lastName}
                  required
                  minLength={2}
                  maxLength={60}
                />
              </label>
            </div>
            <label>
              سابقه کار (سال)
              <input
                name="experience"
                type="number"
                min="0"
                max="80"
                defaultValue={profile.experience}
                required
              />
            </label>
            <label>
              درباره من
              <textarea
                name="bio"
                defaultValue={profile.bio}
                maxLength={1200}
                rows={4}
              />
            </label>
            {profile.uploadsAvailable && (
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
              ذخیره مشخصات
            </button>
          </form>
          <section className="workspace-section">
            <h3>مدارک هویتی</h3>
            <p>{states[profile.verification]}</p>
            {!profile.uploadsAvailable ? (
              <p>بارگذاری مدارک هنوز فعال نشده است.</p>
            ) : (
              <>
                <p>
                  مدارک فقط برای بررسی هویت در اختیار مدیر مجاز قرار می‌گیرند.
                  تصویر خوانای JPG یا PNG انتخاب کنید. حجم تصویر هنگام ارسال
                  کاهش می‌یابد.
                </p>
                <div className="workspace-pair">
                  {docTypes.map(([key, label]) => (
                    <label key={key}>
                      {label}
                      {profile.documents.includes(key) && " · دریافت شد"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png"
                        disabled={busy || !profile.hasNationalId}
                        onChange={(e) => upload(key, e.currentTarget)}
                      />
                    </label>
                  ))}
                </div>
              </>
            )}
          </section>
          {specialties.length > 0 && (
            <section className="workspace-section">
              <h3>تعرفه‌های پیشنهادی</h3>
              {profile.rates
                .filter((r) => specialties.some((s) => s.id === r.service))
                .map((r) => (
                  <p key={r.service}>
                    {specialties.find((s) => s.id === r.service).name} ·{" "}
                    {money(r.price)}
                  </p>
                ))}
              <form className="workspace-form" onSubmit={rate}>
                <label>
                  تخصص
                  <select name="service">
                    {specialties.map((s) => (
                      <option value={s.id} key={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  تعرفه به تومان
                  <input
                    name="price"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="خالی بگذارید تا تعرفه حذف شود"
                  />
                </label>
                <button className="button secondary" disabled={busy}>
                  ذخیره تعرفه
                </button>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export function ServicePicker({ services }) {
  const [query, setQuery] = useState("");
  const [id, setId] = useState("");
  const results = services
    .filter((s) => normalize(s.name).includes(normalize(query)))
    .slice(0, 30);
  return (
    <>
      <label>
        جست‌وجوی خدمت
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <label>
        خدمت
        <select
          name="service"
          required
          value={id}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">انتخاب خدمت</option>
          {id && !results.some((s) => s.id === id) && (
            <option value={id}>
              {services.find((s) => s.id === id)?.name}
            </option>
          )}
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

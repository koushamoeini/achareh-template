import React, { useEffect, useState } from "react";
import { api, digits } from "../shared/lib";

export default function SpecialistRates({ services }) {
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api("/professional/rates", { signal: controller.signal })
      .then((rows) =>
        setValues(
          Object.fromEntries(rows.map((r) => [r.service, String(r.price)])),
        ),
      )
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, []);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const rates = services
        .filter((s) => values[s.id]?.trim())
        .map((s) => ({ service: s.id, price: Number(digits(values[s.id])) }));
      await api("/professional/rates", {
        method: "PUT",
        body: JSON.stringify({ rates }),
      });
      setNotice("تعرفه‌های پیشنهادی ذخیره شد.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!services.length) return null;
  return (
    <section className="account-password-section">
      <h2>تعرفه پیشنهادی تخصص‌ها</h2>
      <p>اختیاری است. مبلغ نهایی را پس از گفتگو با مشتری توافق می‌کنید.</p>
      <form className="workspace-form" onSubmit={save}>
        {services.map((s) => (
          <label key={s.id}>
            {s.name} (تومان)
            <input
              dir="ltr"
              inputMode="numeric"
              value={values[s.id] || ""}
              onChange={(e) =>
                setValues((v) => ({ ...v, [s.id]: digits(e.target.value) }))
              }
              placeholder="بدون تعرفه پیشنهادی"
            />
          </label>
        ))}
        <button className="button secondary" disabled={busy}>
          {busy ? "در حال ذخیره…" : "ذخیره تعرفه‌ها"}
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </form>
    </section>
  );
}

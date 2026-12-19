import React, { useEffect, useState } from "react";
import { api } from "../shared/lib";

export default function PublicProfileSettings() {
  const [published, setPublished] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    api("/professional/public-profile", { signal: request.signal })
      .then((result) => setPublished(result.published))
      .catch((failure) => {
        if (!request.signal.aborted) setError(failure.message);
      });
    return () => request.abort();
  }, []);

  async function change(event) {
    setBusy(true);
    setError("");
    try {
      const result = await api("/professional/public-profile", {
        method: "PUT",
        body: JSON.stringify({ published: event.target.checked }),
      });
      setPublished(result.published);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-panel">
      <h2>نمایش عمومی پروفایل</h2>
      <p>
        با فعال‌کردن این گزینه، نام، معرفی و تخصص‌های شما در صفحات خدمات نمایش
        داده می‌شود.
      </p>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={Boolean(published)}
          disabled={busy || published === null}
          onChange={change}
        />
        نمایش پروفایل در فهرست متخصصان
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

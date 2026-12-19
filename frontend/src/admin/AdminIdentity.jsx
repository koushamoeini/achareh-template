import React, { useEffect, useState } from "react";
import { useAuth } from "../account/Auth";
import { api } from "../shared/lib";
import { Icon } from "../shared/ui";

const documents = {
  "birth-certificate": "شناسنامه",
  "national-card": "کارت ملی",
  portrait: "عکس پرسنلی",
  video: "ویدئوی احراز هویت",
};
const statuses = {
  pending: "پرونده قدیمی",
  submitted: "در انتظار بررسی",
  approved: "تأیید شده",
  rejected: "نیازمند اصلاح",
};

export function IdentityQueue() {
  const [rows, setRows] = useState(null);
  const [identity, setIdentity] = useState(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api("/admin/identity", { signal: controller.signal })
      .then(setRows)
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, []);
  async function open(id) {
    setBusy(true);
    setError("");
    setNote("");
    setIdentity(null);
    try {
      setIdentity({ id, ...(await api(`/admin/identity/${id}`)) });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  async function review(id, verification) {
    setBusy(true);
    setError("");
    try {
      await api(`/admin/identity/${id}`, {
        method: "PUT",
        body: JSON.stringify({
          verification,
          revision: identity.revision,
          note,
        }),
      });
      setRows((current) =>
        current.map((row) => (row.id === id ? { ...row, verification } : row)),
      );
      setIdentity(null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="workspace-section">
      <h1>بررسی احراز هویت متخصص‌ها</h1>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!rows && !error && <p role="status">در حال دریافت پرونده‌ها…</p>}
      {rows?.length === 0 && <p>پرونده‌ای برای بررسی وجود ندارد.</p>}
      {rows?.map((row) => (
        <article className="workspace-tile" key={row.id}>
          <div className="workspace-pair">
            <h2>
              {row.firstName} {row.lastName}
            </h2>
            <p>{statuses[row.verification]}</p>
          </div>
          {identity?.id !== row.id ? (
            <button
              type="button"
              className="button secondary"
              onClick={() => open(row.id)}
              disabled={busy}
            >
              <Icon name="Eye" size={17} /> باز کردن پرونده
            </button>
          ) : (
            <>
              <p>
                کد ملی <bdi>{identity.nationalId}</bdi>
              </p>
              {identity.captureCode && (
                <p>
                  کد خوانده‌شده در ویدئو باید <bdi>{identity.captureCode}</bdi>{" "}
                  باشد.
                </p>
              )}
              {identity.reviewNote && <p>{identity.reviewNote}</p>}
              <div className="workspace-pair identity-review-media">
                {Object.entries(documents)
                  .filter(([kind]) => identity.documents.includes(kind))
                  .map(([kind, label]) => {
                    const src = `/api/admin/identity/${row.id}/${kind}`;
                    return (
                      <figure key={kind}>
                        <figcaption>{label}</figcaption>
                        {kind === "video" ? (
                          <video
                            src={src}
                            controls
                            playsInline
                            preload="none"
                          />
                        ) : (
                          <a href={src} target="_blank" rel="noreferrer">
                            <img src={src} alt={label} loading="lazy" />
                          </a>
                        )}
                      </figure>
                    );
                  })}
              </div>
              {row.verification === "submitted" && (
                <div className="workspace-form">
                  <p>
                    خوانایی مدرک‌ها، تطابق چهره و بیان جمله و کد را بررسی کنید.
                  </p>
                  <label>
                    دلیل درخواست اصلاح
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  </label>
                  <div className="workspace-actions">
                    <button
                      className="button primary"
                      disabled={busy}
                      onClick={() => review(row.id, "approved")}
                    >
                      تأیید پرونده
                    </button>
                    <button
                      className="button secondary"
                      disabled={busy || !note.trim()}
                      onClick={() => review(row.id, "rejected")}
                    >
                      درخواست اصلاح
                    </button>
                  </div>
                </div>
              )}
              <button
                type="button"
                className="text-link"
                onClick={() => setIdentity(null)}
              >
                بستن پرونده
              </button>
            </>
          )}
        </article>
      ))}
    </section>
  );
}

export default function AdminIdentity() {
  const { user, loading } = useAuth();
  return (
    <div className="container page-content">
      {loading ? (
        <p>در حال بررسی دسترسی…</p>
      ) : user?.admin || user?.support ? (
        <IdentityQueue key={user.id} />
      ) : (
        <p>دسترسی کارکنان لازم است.</p>
      )}
    </div>
  );
}

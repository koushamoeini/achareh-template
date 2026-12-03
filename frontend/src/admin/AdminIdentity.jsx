import React, { useEffect, useState } from "react";
import { useAuth } from "../account/Auth";
import { api } from "../shared/lib";

function IdentityQueue() {
  const [rows, setRows] = useState(null);
  const [identity, setIdentity] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const a = new AbortController();
    api("/admin/identity", { signal: a.signal })
      .then(setRows)
      .catch((e) => {
        if (!a.signal.aborted) setError(e.message);
      });
    return () => a.abort();
  }, []);
  async function open(id) {
    setBusy(true);
    setError("");
    setIdentity(null);
    try {
      setIdentity({ id, ...(await api(`/admin/identity/${id}`)) });
    } catch (e) {
      setError(e.message);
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
        body: JSON.stringify({ verification, revision: identity.revision }),
      });
      setRows(rows.map((r) => (r.id === id ? { ...r, verification } : r)));
      setIdentity(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="workspace-section">
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!rows && !error && <p>در حال دریافت مدارک…</p>}
      {rows?.length === 0 && <p>پرونده‌ای برای بررسی وجود ندارد.</p>}
      {rows?.map((row) => (
        <article key={row.id} className="workspace-tile">
          <h2>
            {row.firstName} {row.lastName}
          </h2>
          <p>
            {
              {
                pending: "در انتظار بررسی",
                approved: "تأیید شده",
                rejected: "نیازمند اصلاح",
              }[row.verification]
            }
          </p>
          {identity?.id !== row.id ? (
            <button
              className="button secondary"
              type="button"
              disabled={busy}
              onClick={() => open(row.id)}
            >
              باز کردن پرونده
            </button>
          ) : (
            <>
              <p>
                کد ملی: <bdi>{identity.nationalId}</bdi>
              </p>
              <div className="workspace-actions">
                <a
                  className="button secondary"
                  download
                  href={`/api/admin/identity/${row.id}/national-card`}
                >
                  دریافت کارت ملی
                </a>
                <a
                  className="button secondary"
                  download
                  href={`/api/admin/identity/${row.id}/birth-certificate`}
                >
                  دریافت شناسنامه
                </a>
              </div>
              <div className="workspace-actions">
                <button
                  type="button"
                  className="button primary"
                  disabled={busy}
                  onClick={() => review(row.id, "approved")}
                >
                  تأیید مدارک
                </button>
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() => review(row.id, "rejected")}
                >
                  درخواست اصلاح
                </button>
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setIdentity(null)}
                >
                  بستن پرونده
                </button>
              </div>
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
      <header className="page-title">
        <div>
          <h1>بررسی مدارک متخصص‌ها</h1>
        </div>
      </header>
      {loading ? (
        <p>در حال بررسی دسترسی…</p>
      ) : user?.identityReviewer ? (
        <IdentityQueue key={user.id} />
      ) : (
        <p>این بخش برای مدیران مجاز است.</p>
      )}
    </div>
  );
}

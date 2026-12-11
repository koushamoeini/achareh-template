import React, { useEffect, useState } from "react";
import { api } from "../shared/lib";

const empty = {
  name: "",
  summary: "",
  category: "",
  subcategory: "",
  active: true,
};

export default function ServiceManager() {
  const [catalog, setCatalog] = useState(null);
  const [draft, setDraft] = useState(empty);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const request = new AbortController();
    api("/admin/services", { signal: request.signal })
      .then(setCatalog)
      .catch((failure) => {
        if (!request.signal.aborted) setError(failure.message);
      });
    return () => request.abort();
  }, []);
  function update(changes) {
    setDraft((current) => ({ ...current, ...changes }));
    setNotice("");
  }
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await api(
        draft.id ? `/admin/services/${draft.id}` : "/admin/services",
        {
          method: draft.id ? "PUT" : "POST",
          body: JSON.stringify(draft),
        },
      );
      setCatalog((current) => ({
        ...current,
        services: draft.id
          ? current.services.map((row) => (row.id === saved.id ? saved : row))
          : [...current.services, saved],
      }));
      setDraft(saved);
      setNotice("خدمت ذخیره شد.");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  const groups =
    catalog?.categories.filter((category) => category.subcategories?.length) ||
    [];
  const subgroups =
    groups.find((category) => category.id === draft.category)?.subcategories ||
    [];
  const rows =
    catalog?.services.filter((service) =>
      service.name.includes(query.trim()),
    ) || [];
  return (
    <section>
      <h1>مدیریت خدمات</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!catalog && !error && <p role="status">در حال دریافت خدمات…</p>}
      {catalog && (
        <div className="staff-grid">
          <div className="account-panel staff-list staff-service-list">
            <label>
              جستجوی خدمت
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setDraft(empty);
                setNotice("");
              }}
              disabled={busy}
            >
              خدمت جدید
            </button>
            <div className="staff-service-results">
              {rows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  disabled={busy}
                  aria-pressed={draft.id === row.id}
                  onClick={() => {
                    setDraft({ ...row, active: row.active !== false });
                    setNotice("");
                  }}
                >
                  {row.name}
                  {row.active === false && <small>غیرفعال</small>}
                </button>
              ))}
              {!rows.length && <p>خدمتی پیدا نشد.</p>}
            </div>
          </div>
          <form className="account-panel staff-form" onSubmit={save}>
            <h2>{draft.id ? "ویرایش خدمت" : "خدمت جدید"}</h2>
            <fieldset disabled={busy} className="staff-form">
              <label>
                نام خدمت
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={draft.name}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </label>
              <div className="workspace-pair">
                <label>
                  گروه
                  <select
                    required
                    disabled={Boolean(draft.id)}
                    value={draft.category}
                    onChange={(event) =>
                      update({ category: event.target.value, subcategory: "" })
                    }
                  >
                    <option value="">انتخاب گروه</option>
                    {groups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  زیرگروه
                  <select
                    required
                    disabled={Boolean(draft.id)}
                    value={draft.subcategory}
                    onChange={(event) =>
                      update({ subcategory: event.target.value })
                    }
                  >
                    <option value="">انتخاب زیرگروه</option>
                    {subgroups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                توضیح کوتاه
                <textarea
                  maxLength={500}
                  value={draft.summary || ""}
                  onChange={(event) => update({ summary: event.target.value })}
                />
              </label>
              <label className="staff-service-active">
                <input
                  type="checkbox"
                  checked={draft.active}
                  onChange={(event) => update({ active: event.target.checked })}
                />{" "}
                نمایش در فهرست خدمات
              </label>
              <button className="button primary">
                {busy ? "در حال ذخیره…" : "ذخیره خدمت"}
              </button>
            </fieldset>
            {notice && <p role="status">{notice}</p>}
          </form>
        </div>
      )}
    </section>
  );
}

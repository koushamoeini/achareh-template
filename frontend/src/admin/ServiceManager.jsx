import React, { useEffect, useState } from "react";
import { api } from "../shared/lib";

const empty = {
  name: "",
  summary: "",
  category: "",
  subcategory: "",
  active: true,
  slug: "",
  service_area: "local",
  general_indexable: false,
  city_indexable: false,
};

function PriceRange({ title, value, onChange }) {
  function change(field, input) {
    const updated = {
      ...(value || {}),
      [field]: input === "" ? null : Number(input),
    };
    onChange(updated.min == null && updated.max == null ? null : updated);
  }
  return (
    <fieldset className="workspace-pair">
      <legend>{title}</legend>
      <label>
        از (تومان)
        <input
          type="number"
          min="1"
          max="1000000000"
          required={value?.max != null}
          value={value?.min ?? ""}
          onChange={(event) => change("min", event.target.value)}
        />
      </label>
      <label>
        تا (تومان)
        <input
          type="number"
          min={value?.min || 1}
          max="1000000000"
          required={value?.min != null}
          value={value?.max ?? ""}
          onChange={(event) => change("max", event.target.value)}
        />
      </label>
    </fieldset>
  );
}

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
                اسلاگ خدمت
                <input
                  dir="ltr"
                  required
                  maxLength={100}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  value={draft.slug}
                  onChange={(event) => update({ slug: event.target.value })}
                />
                {draft.id && (
                  <small>
                    با تغییر اسلاگ، آدرس قبلی به آدرس جدید منتقل می‌شود.
                  </small>
                )}
              </label>
              <label>
                نوع ارائه
                <select
                  disabled={Boolean(draft.id)}
                  value={draft.service_area}
                  onChange={(event) =>
                    update({ service_area: event.target.value })
                  }
                >
                  <option value="local">محلی</option>
                  <option value="national">سراسری</option>
                </select>
              </label>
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
                  checked={Boolean(draft.general_indexable)}
                  onChange={(event) =>
                    update({ general_indexable: event.target.checked })
                  }
                />
                محتوای صفحه راهنما برای ایندکس تأیید شده است
              </label>
              <PriceRange
                title="بازه قیمت عمومی"
                value={draft.public_price}
                onChange={(public_price) => update({ public_price })}
              />
              {draft.service_area === "local" && (
                <PriceRange
                  title="بازه قیمت تهران"
                  value={draft.tehran_price}
                  onChange={(tehran_price) => update({ tehran_price })}
                />
              )}
              {draft.service_area === "local" && (
                <label className="staff-service-active">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.city_indexable)}
                    onChange={(event) =>
                      update({ city_indexable: event.target.checked })
                    }
                  />
                  محتوای صفحه تهران برای ایندکس تأیید شده است
                </label>
              )}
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

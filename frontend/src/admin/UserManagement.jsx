import React, { useEffect, useRef, useState } from "react";
import { api, fa, money } from "../shared/lib";
import { Icon } from "../shared/ui";

const pageSize = 50;
const initialFilters = {
  q: "",
  role: "",
  status: "",
  verification: "",
  sort: "newest",
};
const verificationLabels = {
  incomplete: "ناقص",
  pending: "در انتظار بررسی",
  approved: "تأییدشده",
  rejected: "ردشده",
};
const requestLabels = {
  open: "باز",
  awaiting_acceptance: "در انتظار پذیرش",
  hired: "در حال انجام",
  awaiting_confirmation: "در انتظار تأیید",
  completed: "انجام‌شده",
  closed: "بسته",
};
const paymentLabels = {
  requesting: "در حال ایجاد",
  pending: "در انتظار",
  paid: "تأییدشده",
  failed: "ناموفق",
  cancelled: "لغوشده",
};
const dates = new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium",
  timeZone: "Asia/Tehran",
});
const userRole = (user) =>
  user.admin
    ? "ادمین"
    : user.support
      ? "پشتیبان"
      : user.role === "professional"
        ? "متخصص"
        : "مشتری";

function Filter({ label, name, options }) {
  return (
    <label>
      {label}
      <select name={name}>
        {options.map(([value, title]) => (
          <option key={value} value={value}>
            {title}
          </option>
        ))}
      </select>
    </label>
  );
}

function Activity({ title, items, render }) {
  return (
    <section className="admin-user-activity">
      <h3>{title}</h3>
      {items.length ? (
        <ul>
          {items.map((item, index) => (
            <li key={item.id ?? index}>{render(item)}</li>
          ))}
        </ul>
      ) : (
        <p className="muted">موردی ثبت نشده است.</p>
      )}
    </section>
  );
}

function UserDetails({ id, actor, canReviewIdentity, onUpdated }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [administrator, setAdministrator] = useState(false);
  const path = `/admin/users/${encodeURIComponent(id)}`;
  useEffect(() => {
    const request = new AbortController();
    api(path, { signal: request.signal })
      .then((result) => {
        setDetail(result);
        setAdministrator(Boolean(result.user.admin));
      })
      .catch((failure) => {
        if (!request.signal.aborted) setError(failure.message);
      });
    return () => request.abort();
  }, [path]);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const { user } = detail;
    const checked = (name) =>
      form.elements[name].disabled ? Boolean(user[name]) : fields.has(name);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(path, {
        method: "PATCH",
        body: JSON.stringify({
          name: fields.get("name"),
          admin: checked("admin"),
          support: checked("support"),
          suspended: checked("suspended"),
          identityReviewer: administrator && checked("identityReviewer"),
          revokeSessions: fields.has("revokeSessions"),
        }),
      });
      setDetail(await api(path));
      form.elements.revokeSessions.checked = false;
      onUpdated();
      setNotice("تغییرات حساب ذخیره شد.");
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (!detail)
    return (
      <p role={error ? "alert" : "status"}>
        {error || "در حال دریافت پرونده…"}
      </p>
    );
  const { user, profile, requests, tickets, wallet, activity } = detail;
  const ownAccount = user.id === actor;
  const protectedAdmin = user.identityReviewer && !canReviewIdentity;
  const staffAllowed = user.role === "customer" && !ownAccount;
  return (
    <div className="admin-user-details">
      <div className="admin-user-metadata">
        <b>{userRole(user)}</b>
        <span dir="ltr">{user.phone}</span>
        <span>عضویت {dates.format(new Date(user.createdAt))}</span>
        <span>{user.suspended ? "غیرفعال" : "فعال"}</span>
      </div>
      {profile && (
        <div>
          <strong>
            {profile.firstName} {profile.lastName}
          </strong>
          <p>مدارک {verificationLabels[user.verification]}</p>
          {!!profile.specialties.length && (
            <p>{profile.specialties.join("، ")}</p>
          )}
          {canReviewIdentity && (
            <a className="text-link" href="/admin/identity">
              بررسی مدارک متخصص‌ها
            </a>
          )}
        </div>
      )}
      <form className="workspace-form" onSubmit={save}>
        <label>
          نام حساب
          <input
            name="name"
            defaultValue={user.name}
            minLength={3}
            maxLength={100}
            required
          />
        </label>
        <div className="admin-user-permissions">
          <label>
            <input
              name="admin"
              type="checkbox"
              checked={administrator}
              disabled={!staffAllowed || protectedAdmin}
              onChange={(event) => setAdministrator(event.target.checked)}
            />{" "}
            دسترسی مدیریت
          </label>
          <label>
            <input
              name="support"
              type="checkbox"
              defaultChecked={Boolean(user.support)}
              disabled={!staffAllowed}
            />{" "}
            دسترسی پشتیبانی
          </label>
          <label>
            <input
              name="identityReviewer"
              type="checkbox"
              defaultChecked={Boolean(user.identityReviewer)}
              disabled={ownAccount || !canReviewIdentity || !administrator}
            />{" "}
            بررسی مدارک
          </label>
          <label>
            <input
              name="suspended"
              type="checkbox"
              defaultChecked={Boolean(user.suspended)}
              disabled={ownAccount || protectedAdmin}
            />{" "}
            غیرفعال کردن حساب
          </label>
          <label>
            <input
              name="revokeSessions"
              type="checkbox"
              disabled={ownAccount}
            />{" "}
            خروج از تمام نشست‌ها
          </label>
        </div>
        <button className="button primary" disabled={busy}>
          {busy ? "در حال ذخیره…" : "ذخیره تغییرات"}
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </form>
      <div className="admin-user-activity-grid">
        <Activity
          title="درخواست‌های اخیر"
          items={requests}
          render={(item) => (
            <>
              <b>{item.title}</b>
              <span>
                {item.city} · {requestLabels[item.status] || "ثبت‌شده"}
              </span>
            </>
          )}
        />
        <Activity
          title="تیکت‌های اخیر"
          items={tickets}
          render={(item) => (
            <>
              <b>{item.subject}</b>
              <span>{item.closed ? "بسته" : "باز"}</span>
            </>
          )}
        />
        {wallet && (
          <Activity
            title={`کیف پول · ${money(wallet.balance)}`}
            items={wallet.transactions}
            render={(item) => (
              <>
                <b>{money(item.amount)}</b>
                <span>
                  {paymentLabels[item.status] || "ثبت‌شده"} ·{" "}
                  {dates.format(new Date(item.createdAt))}
                </span>
              </>
            )}
          />
        )}
        <Activity
          title="تغییرات مدیریتی"
          items={activity}
          render={(item) => (
            <>
              <b>{item.changes}</b>
              <span>
                {item.actor} · {dates.format(new Date(item.createdAt))}
              </span>
            </>
          )}
        />
      </div>
    </div>
  );
}

export default function UserManagement() {
  const filterForm = useRef(null);
  const [filters, setFilters] = useState(initialFilters);
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [opened, setOpened] = useState(null);

  useEffect(() => {
    const request = new AbortController();
    api(
      `/admin/users?${new URLSearchParams({ ...filters, offset, page: "1" })}`,
      { signal: request.signal },
    )
      .then(setResult)
      .catch((failure) => {
        if (!request.signal.aborted) setError(failure.message);
      });
    return () => request.abort();
  }, [filters, offset, refresh]);

  function apply(nextFilters, nextOffset = 0) {
    setOpened(null);
    setError("");
    setResult(null);
    setFilters({ ...nextFilters });
    setOffset(nextOffset);
  }

  return (
    <section className="account-panel staff-form admin-users-panel">
      <header className="admin-users-heading">
        <h1>مدیریت کاربران</h1>
        {result && <span>{fa(result.total)} حساب</span>}
      </header>
      <form
        ref={filterForm}
        className="admin-users-filters"
        onSubmit={(event) => {
          event.preventDefault();
          apply(Object.fromEntries(new FormData(event.currentTarget)));
        }}
      >
        <label>
          جست‌وجو
          <input name="q" maxLength={100} placeholder="نام، موبایل یا شناسه" />
        </label>
        <Filter
          label="نوع حساب"
          name="role"
          options={[
            ["", "همه"],
            ["customer", "مشتری"],
            ["professional", "متخصص"],
            ["support", "پشتیبان"],
            ["admin", "ادمین"],
          ]}
        />
        <Filter
          label="وضعیت حساب"
          name="status"
          options={[
            ["", "همه"],
            ["active", "فعال"],
            ["suspended", "غیرفعال"],
          ]}
        />
        <Filter
          label="وضعیت مدارک"
          name="verification"
          options={[["", "همه"], ...Object.entries(verificationLabels)]}
        />
        <Filter
          label="ترتیب"
          name="sort"
          options={[
            ["newest", "جدیدترین"],
            ["oldest", "قدیمی‌ترین"],
            ["name", "نام"],
          ]}
        />
        <div className="workspace-actions">
          <button className="button primary">اعمال فیلتر</button>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              filterForm.current.reset();
              apply(initialFilters);
            }}
          >
            پاک کردن
          </button>
        </div>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!result && !error && <p role="status">در حال دریافت کاربران…</p>}
      {result?.rows.length === 0 && <p>کاربری با این فیلترها پیدا نشد.</p>}
      {!!result?.rows.length && (
        <div className="staff-table admin-users-table">
          <table>
            <thead>
              <tr>
                <th>نام و موبایل</th>
                <th>نوع حساب</th>
                <th>وضعیت</th>
                <th>عضویت</th>
                <th>پرونده</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <React.Fragment key={row.id}>
                  <tr>
                    <td>
                      <strong>{row.name}</strong>
                      <small dir="ltr">{row.phone}</small>
                    </td>
                    <td>{userRole(row)}</td>
                    <td>{row.suspended ? "غیرفعال" : "فعال"}</td>
                    <td>{dates.format(new Date(row.createdAt))}</td>
                    <td>
                      <button
                        type="button"
                        className="text-link"
                        aria-expanded={opened === row.id}
                        aria-label={`پرونده ${row.name}`}
                        onClick={() =>
                          setOpened(opened === row.id ? null : row.id)
                        }
                      >
                        {opened === row.id ? "بستن" : "مشاهده"}{" "}
                        <Icon name="ChevronDown" size={16} />
                      </button>
                    </td>
                  </tr>
                  {opened === row.id && (
                    <tr>
                      <td colSpan={5}>
                        <UserDetails
                          id={row.id}
                          actor={result.actor}
                          canReviewIdentity={result.canReviewIdentity}
                          onUpdated={() => setRefresh((value) => value + 1)}
                        />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="workspace-actions">
        {offset > 0 && (
          <button
            className="button secondary"
            onClick={() => apply(filters, offset - pageSize)}
          >
            صفحه قبل
          </button>
        )}
        {result && offset + pageSize < result.total && (
          <button
            className="button secondary"
            onClick={() => apply(filters, offset + pageSize)}
          >
            صفحه بعد
          </button>
        )}
      </div>
    </section>
  );
}

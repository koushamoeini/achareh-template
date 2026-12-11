import React, { useEffect, useState } from "react";
import { api } from "../shared/lib";
import { Icon } from "../shared/ui";

export default function ServiceHistory() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const request = new AbortController();
    api("/workspace?view=history", { signal: request.signal })
      .then(({ requests }) => setRows(requests))
      .catch((failure) => {
        if (!request.signal.aborted) setError(failure.message);
      });
    return () => request.abort();
  }, []);
  return (
    <section className="compact-history">
      <h2>سوابق خدمات</h2>
      {error && <p role="alert">{error}</p>}
      {!rows && !error && <p role="status">در حال دریافت سوابق…</p>}
      {rows?.length === 0 && <p>هنوز خدمت پایان‌یافته‌ای ثبت نشده است.</p>}
      {!!rows?.length && <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <Icon name="ClipboardList" size={18} />
            <div>
              <strong>{row.title}</strong>
              <small>{row.serviceName} · {row.city} · {new Date(row.created).toLocaleDateString("fa-IR")}</small>
            </div>
            <span className="dashboard-status">{row.status === "completed" ? "انجام شد" : "بسته شد"}</span>
          </li>
        ))}
      </ul>}
    </section>
  );
}

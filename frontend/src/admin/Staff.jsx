import React, { useEffect, useState } from "react";
import { useAuth } from "../account/Auth";
import { api } from "../shared/lib";
import { Icon } from "../shared/ui";
import "../styles/staff.css";

function send(path, data, method = "POST") {
  return api(path, { method, body: JSON.stringify(data) });
}

function Access({ title, path, allowed, children, heading }) {
  const { user, loading } = useAuth();
  return (
    <div className="container page-content staff-page">
      {heading || <h1>{title}</h1>}
      {loading ? (
        <p role="status">در حال بررسی دسترسی…</p>
      ) : !user ? (
        <a
          className="button primary"
          href={`/account?next=${encodeURIComponent(path)}`}
        >
          ورود به حساب
        </a>
      ) : allowed(user) ? (
        children
      ) : (
        <p role="alert">دسترسی به این پنل برای حساب شما فعال نیست.</p>
      )}
    </div>
  );
}

export function SiteNotice() {
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api("/site-notice", { signal: controller.signal })
      .then(({ body }) => setNotice(body))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return notice ? (
    <div className="site-notice">
      <div className="container">{notice}</div>
    </div>
  ) : null;
}

function NoticeEditor() {
  const [body, setBody] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api("/site-notice", { signal: controller.signal })
      .then((data) => setBody(data.body))
      .catch((e) => {
        if (!controller.signal.aborted) setStatus(e.message);
      });
    return () => controller.abort();
  }, []);
  return (
    <form
      className="account-panel staff-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setStatus("");
        try {
          await send("/admin/site-notice", { body }, "PUT");
          setStatus("اعلان ذخیره شد.");
        } catch (e) {
          setStatus(e.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>اعلان صفحه اصلی</h2>
      <label>
        متن اعلان
        <textarea
          value={body ?? ""}
          maxLength={240}
          disabled={body === null || busy}
          onChange={(e) => setBody(e.target.value)}
        />
      </label>
      <small>برای برداشتن اعلان، متن را خالی و ذخیره کنید.</small>
      <button className="button primary" disabled={body === null || busy}>
        ذخیره اعلان
      </button>
      <div role="status">{status}</div>
    </form>
  );
}

const adminTools = [
  ["/admin/services", "Wrench", "خدمات", "ویرایش و انتشار خدمات"],
  ["/admin/users", "UsersRound", "کاربران", "فیلتر حساب‌ها، مشاهده پرونده و مدیریت دسترسی"],
  ["/admin/orders", "ClipboardList", "سفارش‌ها", "ارجاع سفارش به متخصص"],
  [
    "/admin/support",
    "Headphones",
    "صندوق پشتیبانی",
    "پیگیری و پاسخ به تیکت‌ها",
  ],
  ["/admin/blog", "FileText", "مجله", "مدیریت مقاله‌ها و پیش‌نویس‌ها"],
  ["/admin/ads", "Megaphone", "تبلیغات", "ساخت و انتشار کمپین‌ها"],
];

export function AdminDesk() {
  return (
    <Access
      title="مدیریت سایت"
      path="/admin"
      allowed={(user) => user.admin}
      heading={
        <header className="admin-desk-heading">
          <span className="admin-desk-icon">
            <Icon name="LayoutGrid" size={28} />
          </span>
          <h1>پیشخوان مدیریت</h1>
        </header>
      }
    >
      <div className="admin-desk-grid">
        <nav
          aria-label="ابزارهای مدیریت"
          className="staff-tools admin-desk-links"
        >
          {adminTools.map(([href, icon, title, description]) => (
            <a className="account-panel admin-tool-card" key={href} href={href}>
              <span className="admin-desk-icon">
                <Icon name={icon} size={21} />
              </span>
              <strong>{title}</strong>
              <span className="admin-tool-description">{description}</span>
              <Icon name="ChevronLeft" size={17} className="admin-tool-arrow" />
            </a>
          ))}
        </nav>
        <NoticeEditor />
      </div>
    </Access>
  );
}

const roleLabels = { customer: "مشتری", professional: "متخصص" };

function SupportRequestSelect({ role, busy }) {
  const [requests, setRequests] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api("/support/requests", { signal: controller.signal })
      .then(setRequests)
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, []);
  return (
    <label>
      درخواست مربوطه
      <select name="requestId" defaultValue="" disabled={busy}>
        <option value="">سؤال عمومی</option>
        {requests?.map((request) => (
          <option key={request.id} value={request.id}>
            {request.title} ·{" "}
            {new Date(request.created).toLocaleDateString("fa-IR", {
              timeZone: "Asia/Tehran",
            })}
          </option>
        ))}
      </select>
      <small role="status">
        {error ||
          (!requests
            ? "در حال دریافت درخواست‌ها…"
            : role === "professional"
              ? "برای پیگیری، یکی از کارهای تکمیل‌شده را انتخاب کنید."
              : "برای پیگیری، یکی از درخواست‌هایی را که ثبت کرده‌اید انتخاب کنید.")}
      </small>
    </label>
  );
}

function Tickets({ staff }) {
  const { user } = useAuth();
  const root = staff ? "/staff/tickets" : "/support/tickets";
  const [closed, setClosed] = useState(false);
  const [selected, select] = useState("");
  const [tickets, setTickets] = useState(null);
  const [page, setPage] = useState(0);
  const [snapshot, setSnapshot] = useState(null);
  const [older, setOlder] = useState([]);
  const [historyComplete, setHistoryComplete] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const thread = snapshot?.id === selected ? snapshot : null;
  const query = `?offset=${page * 100}${staff ? `&closed=${Number(closed)}` : ""}`;
  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    let loading = false;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const [list, detail] = await Promise.all([
          api(root + query, options),
          selected ? api(`${root}/${selected}`, options) : null,
        ]);
        if (controller.signal.aborted) return;
        setTickets(list);
        setSnapshot(detail);
      } catch (e) {
        if (!controller.signal.aborted) setError(e.message);
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [root, query, selected, revision]);
  function choose(id) {
    select(id);
    setOlder([]);
    setHistoryComplete(false);
    setError("");
  }
  async function action(run) {
    setBusy(true);
    setError("");
    try {
      await run();
      setRevision((n) => n + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const messages = thread
    ? [
        ...older.filter(
          (message) => message.id < (thread.messages[0]?.id ?? Infinity),
        ),
        ...thread.messages,
      ]
    : [];
  return (
    <>
      {staff && (
        <div className="workspace-actions">
          <label>
            وضعیت تیکت‌ها{" "}
            <select
              disabled={busy}
              value={closed ? "closed" : "open"}
              onChange={(e) => {
                choose("");
                setTickets(null);
                setPage(0);
                setClosed(e.target.value === "closed");
              }}
            >
              <option value="open">باز</option>
              <option value="closed">بسته</option>
            </select>
          </label>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="staff-grid">
        <section className="account-panel staff-list">
          <h2>{staff ? "تیکت‌های ورودی" : "تیکت‌های من"}</h2>
          {!tickets && !error && <p role="status">در حال دریافت تیکت‌ها…</p>}
          {tickets?.length === 0 && <p>تیکتی برای نمایش وجود ندارد.</p>}
          {tickets?.map((ticket) => (
            <button
              type="button"
              key={ticket.id}
              disabled={busy}
              aria-pressed={selected === ticket.id}
              onClick={() => choose(ticket.id)}
            >
              <strong>{ticket.subject}</strong>
              <small>
                {ticket.closed ? "بسته" : "باز"}
                {staff &&
                  ` · ${roleLabels[ticket.requesterRole] || "درخواست‌کننده"}`}
              </small>
            </button>
          ))}
          {(page > 0 || tickets?.length === 100) && (
            <div className="workspace-actions">
              <button
                type="button"
                disabled={busy || page === 0}
                onClick={() => {
                  setTickets(null);
                  setPage(page - 1);
                }}
              >
                صفحه قبل
              </button>
              <button
                type="button"
                disabled={busy || tickets?.length !== 100}
                onClick={() => {
                  setTickets(null);
                  setPage(page + 1);
                }}
              >
                صفحه بعد
              </button>
            </div>
          )}
          {!staff && (
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => choose("")}
            >
              تیکت جدید
            </button>
          )}
        </section>
        <section className="account-panel staff-form">
          {selected && !thread && !error && (
            <p role="status">در حال دریافت گفتگو…</p>
          )}
          {thread && (
            <>
              <h2>{thread.subject}</h2>
              <p className="staff-ticket-context">
                {staff && (
                  <span>
                    {roleLabels[thread.requesterRole] || "درخواست‌کننده"}
                  </span>
                )}
                <span>
                  {thread.requestTitle
                    ? `درخواست مربوطه: ${thread.requestTitle}`
                    : "سؤال عمومی"}
                </span>
              </p>
              {!historyComplete && thread.messages.length === 50 && (
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() =>
                    action(async () => {
                      const data = await api(
                        `${root}/${selected}?before=${messages[0].id}`,
                      );
                      setOlder((current) => [...data.messages, ...current]);
                      setHistoryComplete(data.messages.length < 50);
                    })
                  }
                >
                  پیام‌های قبلی
                </button>
              )}
              <ol className="staff-messages">
                {messages.map((message) => (
                  <li key={message.id}>
                    <strong>
                      {message.staff
                        ? (user.admin && message.staffAuthor) || "پشتیبانی"
                        : staff
                          ? roleLabels[thread.requesterRole] || "درخواست‌کننده"
                          : "شما"}
                    </strong>
                    <p>{message.body}</p>
                  </li>
                ))}
              </ol>
              {thread.closed ? (
                <p>این تیکت بسته شده است.</p>
              ) : (
                <form
                  className="staff-form"
                  key={thread.id}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const body = new FormData(form).get("body");
                    action(async () => {
                      await send(`${root}/${selected}`, { body });
                      form.reset();
                    });
                  }}
                >
                  <label>
                    پاسخ
                    <textarea
                      name="body"
                      required
                      maxLength={3000}
                      disabled={busy}
                    />
                  </label>
                  <button className="button primary" disabled={busy}>
                    {busy ? "در حال ارسال…" : "ارسال پاسخ"}
                  </button>
                </form>
              )}
              {staff && user.admin && (
                <button
                  type="button"
                  className="button secondary"
                  disabled={busy}
                  onClick={() =>
                    action(() =>
                      send(
                        `${root}/${selected}/status`,
                        { closed: !thread.closed },
                        "PUT",
                      ),
                    )
                  }
                >
                  {thread.closed ? "بازگشایی تیکت" : "بستن تیکت"}
                </button>
              )}
            </>
          )}
          {!selected &&
            (staff ? (
              <p>برای خواندن و پاسخ دادن، یک تیکت انتخاب کنید.</p>
            ) : (
              <form
                className="staff-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  action(async () => {
                    const { id } = await send(root, data);
                    choose(id);
                  });
                }}
              >
                <h2>ثبت تیکت جدید</h2>
                <SupportRequestSelect role={user?.role} busy={busy} />
                <label>
                  موضوع
                  <input
                    name="subject"
                    required
                    maxLength={120}
                    disabled={busy}
                  />
                </label>
                <label>
                  شرح مشکل
                  <textarea
                    name="body"
                    required
                    maxLength={3000}
                    disabled={busy}
                  />
                </label>
                <button className="button primary" disabled={busy}>
                  {busy ? "در حال ارسال…" : "ثبت تیکت"}
                </button>
              </form>
            ))}
        </section>
      </div>
    </>
  );
}

export function SupportDesk({ staff = false, embedded = false }) {
  if (embedded && !staff)
    return (
      <div className="staff-page">
        <Tickets staff={false} />
      </div>
    );
  return (
    <Access
      title={staff ? "صندوق پشتیبانی" : "پشتیبانی"}
      path={staff ? "/admin/support" : "/support"}
      allowed={(user) => !staff || user.admin || user.support}
    >
      <Tickets key={String(staff)} staff={staff} />
    </Access>
  );
}

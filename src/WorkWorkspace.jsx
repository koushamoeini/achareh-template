import React, { useCallback, useEffect, useRef, useState } from "react";
import { api, fa } from "./lib";
import { Icon } from "./ui";
import { ServicePicker } from "./SpecialistProfile";
import { useLocation } from "./Location";

const statusNames = {
  open: "باز",
  hired: "در حال انجام",
  awaiting_acceptance: "در انتظار پذیرش متخصص",
  awaiting_confirmation: "در انتظار تأیید مشتری",
  completed: "انجام شد",
  closed: "بسته",
};
const write = (path, method, body = {}) =>
  api(path, { method, body: JSON.stringify(body) });

function ReviewForm({ onSave, confirmCompletion = false }) {
  const [rating, setRating] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await onSave({
        rating,
        comment: data.get("comment"),
        completed: data.has("completed"),
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="workspace-form" onSubmit={submit}>
      <fieldset className="workspace-stars">
        <legend>امتیاز به متخصص</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= rating ? "filled" : ""}>
            <input
              type="radio"
              name="rating"
              value={n}
              checked={n === rating}
              onChange={() => setRating(n)}
              required
            />
            <span>
              <Icon name="Star" size={22} />
            </span>
            <span className="workspace-sr">{fa(n)} ستاره</span>
          </label>
        ))}
      </fieldset>
      <label>
        نظر شما
        <textarea name="comment" rows={3} maxLength={1200} />
      </label>
      {confirmCompletion && (
        <label className="workspace-check">
          <input type="checkbox" name="completed" required /> تأیید می‌کنم این
          متخصص کار را انجام داده است.
        </label>
      )}
      <button className="button primary" disabled={busy || !rating}>
        ثبت نظر
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function BookingReview({ id }) {
  const [opened, setOpened] = useState(false);
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  async function open() {
    setOpened(true);
    try {
      setState(await api(`/workspace/booking-review/${id}`));
    } catch (e) {
      setError(e.message);
    }
  }
  if (!opened)
    return (
      <button className="text-link" onClick={open}>
        نظر درباره متخصص
      </button>
    );
  if (error)
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  if (!state) return <p>در حال بررسی سفارش…</p>;
  if (state.reviewed) return <p role="status">نظر شما ثبت شد.</p>;
  if (!state.eligible)
    return <p>ثبت نظر برای سفارش ارجاع‌شده پس از تاریخ خدمت فعال می‌شود.</p>;
  return (
    <ReviewForm
      confirmCompletion
      onSave={async (data) => {
        await write(`/workspace/booking-review/${id}`, "POST", data);
        setState({ reviewed: true });
      }}
    />
  );
}

export function SpecialistCard({ id }) {
  const [person, setPerson] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const a = new AbortController();
    api(`/workspace/specialists/${id}`, { signal: a.signal })
      .then(setPerson)
      .catch((e) => {
        if (!a.signal.aborted) setError(e.message);
      });
    return () => a.abort();
  }, [id]);
  if (error)
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  if (!person) return <p>در حال دریافت پروفایل…</p>;
  return (
    <div className="workspace-tile">
      <h3>{person.name}</h3>
      <p>
        {person.city}
        {person.verified && " · مدارک تأیید شده"}
        {person.experience > 0 && ` · ${fa(person.experience)} سال سابقه`}
      </p>
      {person.bio && <p className="workspace-text">{person.bio}</p>}
      <p>{person.specialties.join("، ")}</p>
      {person.rates?.length > 0 && (
        <section>
          <h4>تعرفه پیشنهادی متخصص</h4>
          <p>مبلغ نهایی با توافق شما و متخصص تعیین می‌شود.</p>
          {person.rates.map((r) => (
            <p key={r.name}>
              {r.name}: {fa(r.price)} تومان
            </p>
          ))}
        </section>
      )}

      <h4>
        {person.count
          ? `${fa(Number(person.average.toFixed(1)))} از ۵ · ${fa(person.count)} نظر`
          : "هنوز نظری ثبت نشده است"}
      </h4>
      {person.reviews.map((r, i) => (
        <div className="workspace-review" key={`${r.created}-${i}`}>
          <span>{fa(r.rating)} ★</span>
          {r.comment && <p className="workspace-text">{r.comment}</p>}
        </div>
      ))}
    </div>
  );
}

function Conversation({ thread, user, onHire, onDone }) {
  const url = `/workspace/conversations/${thread.id}`;
  const [data, setData] = useState(null);
  const [older, setOlder] = useState([]);
  const [hasOlder, setHasOlder] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [customerProfile, setCustomerProfile] = useState(null);
  const chatPanel = useRef(null);
  const messageList = useRef(null);
  const followMessages = useRef(true);
  useEffect(() => {
    chatPanel.current?.focus();
  }, []);
  useEffect(() => {
    const a = new AbortController();
    const refresh = () => {
      if (document.hidden) return;
      api(url, { signal: a.signal })
        .then(setData)
        .catch((e) => {
          if (!a.signal.aborted) setError(e.message);
        });
    };
    refresh();
    const interval = setInterval(refresh, 7000);
    return () => {
      a.abort();
      clearInterval(interval);
    };
  }, [url]);
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await write(url, "POST", { body: draft });
      setDraft("");
      setData(await api(url));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const messages = [
    ...new Map(
      [...older, ...(data?.messages || [])].map((m) => [m.id, m]),
    ).values(),
  ].sort((a, b) => a.id - b.id);
  const lastMessage = messages.at(-1)?.id;
  useEffect(() => {
    const list = messageList.current;
    if (list && followMessages.current) list.scrollTop = list.scrollHeight;
  }, [lastMessage]);
  async function loadOlder() {
    try {
      const previous = await api(`${url}?before=${messages[0].id}`);
      setOlder([...previous.messages, ...messages]);
      setHasOlder(previous.hasOlder);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <section
      className="workspace-chat"
      ref={chatPanel}
      tabIndex={-1}
      aria-label="گفتگوی خصوصی"
    >
      <h3>
        {thread.partner} · {thread.title}
      </h3>
      {user.role === "professional" && (
        <div>
          <button
            className="text-link"
            type="button"
            onClick={async () => {
              if (customerProfile) {
                setCustomerProfile(null);
                return;
              }
              try {
                setCustomerProfile(await api(`${url}/customer-profile`));
              } catch (e) {
                setError(e.message);
              }
            }}
          >
            {" "}
            {customerProfile ? "بستن پروفایل مشتری" : "مشاهده پروفایل مشتری"}
          </button>
          {customerProfile && (
            <div className="workspace-tile">
              <strong>{customerProfile.name}</strong>
              <p>مشتری خانه‌یار</p>
            </div>
          )}
        </div>
      )}
      {user.role === "professional" &&
        data &&
        !data.accepted &&
        ["open", "awaiting_acceptance", "hired"].includes(thread.status) && (
          <button
            type="button"
            className="button primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                await write(`${url}/accept`, "PUT");
                setData(await api(url));
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            پذیرش همکاری با مشتری
          </button>
        )}
      {data?.contacts && (
        <div className="workspace-contacts">
          <h4>اطلاعات تماس پس از پذیرش دوطرفه</h4>
          <p>
            مشتری{" "}
            <a href={`tel:${data.contacts.customer}`}>
              <bdi>{data.contacts.customer}</bdi>
            </a>
          </p>
          <p>
            متخصص{" "}
            <a href={`tel:${data.contacts.professional}`}>
              <bdi>{data.contacts.professional}</bdi>
            </a>
          </p>
        </div>
      )}
      {data?.professionalPhone && !data.contacts && (
        <div className="workspace-contacts">
          <h4>شماره متخصص</h4>
          <a href={`tel:${data.professionalPhone}`}>
            <bdi>{data.professionalPhone}</bdi>
          </a>
        </div>
      )}
      {data?.address && (
        <div className="workspace-contacts">
          <h4>نشانی درخواست</h4>
          <p>
            {data.address.title} · {data.address.city}، {data.address.street}،
            پلاک {data.address.plaque}
            {data.address.unit ? `، واحد ${data.address.unit}` : ""}
          </p>
        </div>
      )}
      {data && !data.contacts && (
        <p className="muted">
          پس از تأیید متخصص، شماره او برای مشتری نمایش داده می‌شود.
        </p>
      )}
      {user.role === "professional" &&
        thread.status === "hired" &&
        thread.selected === thread.id && (
          <button
            className="button secondary"
            disabled={busy}
            type="button"
            onClick={async () => {
              setBusy(true);
              try {
                await onDone();
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            کار را انجام دادم
          </button>
        )}
      {user.role === "customer" && (
        <>
          <button
            className="text-link"
            type="button"
            aria-expanded={showProfile}
            onClick={() => setShowProfile(!showProfile)}
          >
            پروفایل و نظرات متخصص
          </button>
          {showProfile && <SpecialistCard id={thread.professional} />}
          {thread.status === "open" &&
            messages.some((m) => m.sender === thread.professional) && (
              <button
                className="button secondary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onHire();
                  } catch (e) {
                    setError(e.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                پذیرش همکاری با این متخصص
              </button>
            )}
        </>
      )}
      {(hasOlder ?? data?.hasOlder) && (
        <button type="button" className="text-link" onClick={loadOlder}>
          پیام‌های قدیمی‌تر
        </button>
      )}
      {data && messages.length === 0 && <p>برای شروع، پیام خود را بفرستید.</p>}
      <ul
        className="workspace-messages"
        ref={messageList}
        aria-label="پیام‌های گفتگو"
        onScroll={(e) => {
          const list = e.currentTarget;
          followMessages.current =
            list.scrollHeight - list.scrollTop - list.clientHeight < 48;
        }}
      >
        {messages.map((m) => (
          <li key={m.id} className={m.sender === user.id ? "mine" : ""}>
            <small>
              {m.sender === user.id ? "شما" : thread.partner} ·{" "}
              {new Date(m.created).toLocaleTimeString("fa-IR", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Asia/Tehran",
              })}
            </small>
            <p>{m.body}</p>
          </li>
        ))}
      </ul>
      {data?.writable &&
        [
          "open",
          "awaiting_acceptance",
          "hired",
          "awaiting_confirmation",
        ].includes(thread.status) && (
          <form className="workspace-form" onSubmit={submit}>
            <label>
              پیام
              <textarea
                rows={2}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={2000}
                required
              />
            </label>
            <button className="button primary" disabled={busy || !draft.trim()}>
              {busy ? "در حال ارسال پیام…" : "ارسال پیام"}
            </button>
          </form>
        )}
      {data && !data.writable && <p>این گفتگو بسته شده است.</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export default function WorkWorkspace({ catalog, user, initialService }) {
  const customer = user.role === "customer";
  const {
    addresses,
    active: activeAddress,
    openPicker,
    select: selectAddress,
    loading: addressesLoading,
  } = useLocation();
  const [state, setState] = useState(null);
  const [active, setActive] = useState("");
  const [city, setCity] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [formVersion, resetForm] = useState(0);
  const load = useCallback(
    async (signal) => {
      const data = await api(
        `/workspace${city ? `?city=${encodeURIComponent(city)}` : ""}`,
        { signal },
      );
      if (!signal?.aborted) setState(data);
    },
    [city],
  );
  useEffect(() => {
    const a = new AbortController();
    const refresh = () => {
      if (!document.hidden)
        load(a.signal).catch((e) => {
          if (!a.signal.aborted) setError(e.message);
        });
    };
    refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      a.abort();
      clearInterval(timer);
    };
  }, [load]);
  async function act(action) {
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const status = (id, action, conversation) =>
    write(`/workspace/requests/${id}/status`, "PUT", { action, conversation });
  const activeThread = state?.threads.find((t) => t.id === active);
  return (
    <div className="workspace-section">
      {customer ? (
        <form
          key={formVersion}
          className="workspace-form"
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            act(async () => {
              await write("/workspace/requests", "POST", values);
              resetForm((v) => v + 1);
            });
          }}
        >
          <h3>انتشار درخواست جدید</h3>
          <label>
            عنوان کار
            <input name="title" minLength={4} maxLength={100} required />
          </label>
          <div className="workspace-pair">
            <ServicePicker
              services={catalog.services}
              initialService={initialService}
            />
          </div>
          <div className="workspace-form">
            <label>
              نشانی انجام کار
              <select
                name="addressId"
                value={activeAddress?.id || ""}
                required
                disabled={busy || addressesLoading}
                onChange={(e) => {
                  const selected = addresses.find(
                    (a) => a.id === e.target.value,
                  );
                  if (selected) act(() => selectAddress(selected));
                }}
              >
                <option value="">انتخاب نشانی</option>
                {addresses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} · {a.city}
                  </option>
                ))}
              </select>
            </label>
            {activeAddress?.id && (
              <small>
                {activeAddress.street}، پلاک {activeAddress.plaque}
                {activeAddress.unit ? `، واحد ${activeAddress.unit}` : ""}
              </small>
            )}
            <button
              type="button"
              className="text-link"
              onClick={() => openPicker({ mode: "new" })}
            >
              افزودن نشانی روی نقشه
            </button>
          </div>
          <label>
            شرح کار
            <textarea
              name="description"
              minLength={10}
              maxLength={1500}
              rows={3}
              required
            />
          </label>
          <small>
            عنوان، شهر و شرح برای متخصص‌ها قابل مشاهده است. شماره تماس یا نشانی
            دقیق را در شرح وارد نکنید.
          </small>
          <button
            className="button primary"
            disabled={busy || !activeAddress?.id}
          >
            انتشار درخواست
          </button>
        </form>
      ) : (
        <label className="workspace-form">
          شهر
          <select value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">شهر فعالیت من</option>
            {catalog.cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!state && !error && <p>در حال دریافت درخواست‌ها…</p>}
      {!customer && error.includes("موجودی کیف پول") && (
        <a className="text-link" href="/professional?tab=wallet">
          شارژ کیف پول
        </a>
      )}
      {state && (
        <div className="workspace-grid">
          <section className="workspace-section">
            <h3>
              {customer
                ? "درخواست‌های من"
                : "کارهای در انتظار مرتبط با تخصص من"}
            </h3>
            {!state.requests.length && <p>درخواستی برای نمایش وجود ندارد.</p>}
            {state.requests.map((w) => (
              <article className="workspace-tile" key={w.id}>
                <h4>{w.title}</h4>
                <small>
                  {w.serviceName} · {w.city} · {statusNames[w.status]}
                </small>
                <p className="workspace-text">{w.description}</p>
                {customer && w.address && (
                  <p className="workspace-address">
                    <Icon name="MapPin" size={16} /> {w.address.title} ·{" "}
                    {w.address.city}، {w.address.street}، پلاک{" "}
                    {w.address.plaque}
                    {w.address.unit ? `، واحد ${w.address.unit}` : ""}
                  </p>
                )}
                {!customer && (
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() =>
                      act(async () => {
                        const existing = state.threads.find(
                          (thread) => thread.work === w.id,
                        );
                        if (
                          !existing &&
                          !window.confirm(
                            "برای شروع گفتگو، ۱۰٬۰۰۰ تومان از کیف پول آزمایشی شما کسر می‌شود. ادامه می‌دهید؟",
                          )
                        )
                          return;
                        const { id } = await write(
                          `/workspace/requests/${w.id}/conversation`,
                          "POST",
                        );
                        setActive(id);
                      })
                    }
                  >
                    {state.threads.some((thread) => thread.work === w.id)
                      ? "ادامه گفتگو"
                      : "شروع گفتگو · ۱۰٬۰۰۰ تومان"}
                  </button>
                )}
                {customer &&
                  [
                    "open",
                    "awaiting_acceptance",
                    "hired",
                    "awaiting_confirmation",
                  ].includes(w.status) && (
                    <div className="workspace-actions">
                      {w.status === "awaiting_confirmation" && (
                        <button
                          className="button primary"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                "این کار توسط متخصص انتخاب‌شده انجام شده است؟",
                              )
                            )
                              act(() => status(w.id, "complete"));
                          }}
                        >
                          تأیید انجام کار
                        </button>
                      )}
                      <button
                        className="button secondary"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm("درخواست و گفتگوهای آن بسته شوند؟")
                          )
                            act(() => status(w.id, "cancel"));
                        }}
                      >
                        بستن درخواست
                      </button>
                    </div>
                  )}
                {w.status === "completed" &&
                  (w.rating ? (
                    <p>نظر شما درباره متخصص ثبت شده است.</p>
                  ) : (
                    <ReviewForm
                      onSave={async (data) => {
                        await write(
                          `/workspace/requests/${w.id}/review`,
                          "POST",
                          data,
                        );
                        await load();
                      }}
                    />
                  ))}
              </article>
            ))}
          </section>
          <section className="workspace-section">
            <h3>گفتگوها</h3>
            {!state.threads.length && <p>هنوز گفتگویی شروع نشده است.</p>}
            <div className="workspace-threads">
              {state.threads.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  aria-pressed={t.id === active}
                  onClick={() => setActive(t.id)}
                >
                  <strong>{t.partner}</strong>
                  <span>{t.title}</span>
                  <small>{statusNames[t.status]}</small>
                </button>
              ))}
            </div>
            {activeThread && (
              <Conversation
                key={activeThread.id}
                thread={activeThread}
                user={user}
                onDone={async () => {
                  await write(
                    `/workspace/conversations/${activeThread.id}/completion`,
                    "PUT",
                  );
                  await load();
                }}
                onHire={async () => {
                  await status(activeThread.work, "hire", activeThread.id);
                  await load();
                }}
              />
            )}
          </section>
        </div>
      )}
    </div>
  );
}

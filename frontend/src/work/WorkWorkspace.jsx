import React, { useCallback, useEffect, useRef, useState } from "react";
import { api, fa, navigate } from "../shared/lib";
import { Icon } from "../shared/ui";
import { ServicePicker } from "./SpecialistProfile";
import { useLocation } from "../location/Location";
import { serviceCity } from "../../../shared/location";
import { cityDistricts } from "../../../shared/districts";
import { useConversationUpdates } from "./useConversationUpdates";

async function prepareRequestImage(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("امکان آماده‌سازی تصویر وجود ندارد.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.7, 0.55, 0.4, 0.3]) {
      const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      if (data && data.length <= 253332) return data;
    }
    throw new Error("حجم تصویر زیاد است؛ تصویر کوچک‌تری انتخاب کنید.");
  } finally {
    bitmap.close();
  }
}

function LegacyRequestDistrict({ work, busy, onSave }) {
  const [district, setDistrict] = useState("");
  return (
    <div className="workspace-form">
      <label>
        منطقه این درخواست را انتخاب کنید تا متخصص‌های مرتبط آن را ببینند
        <select value={district} onChange={(e) => setDistrict(e.target.value)}>
          <option value="">انتخاب منطقه {work.city}</option>
          {(cityDistricts[work.city] || []).map((area) => (
            <option key={area} value={area}>
              {area}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="button secondary"
        disabled={busy || !district}
        onClick={() => onSave(district)}
      >
        ثبت منطقه
      </button>
    </div>
  );
}

function RequestImages({ work }) {
  if (!work.images?.length) return null;
  return (
    <div className="request-images" aria-label="تصاویر درخواست">
      {work.images.map((image, index) => (
        <a
          key={image.id}
          href={`/api/workspace/requests/${work.id}/images/${image.id}`}
          target="_blank"
          rel="noreferrer"
        >
          <img
            src={`/api/workspace/requests/${work.id}/images/${image.id}`}
            alt={`تصویر ${fa(index + 1)} درخواست ${work.title}`}
            loading="lazy"
          />
        </a>
      ))}
    </div>
  );
}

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

function RatingSummary({ rating, empty = "هنوز امتیازی ثبت نشده است" }) {
  return rating?.count ? (
    <span className="work-rating">
      <RatingStars value={Math.round(rating.average)} />
      {fa(Number(rating.average.toFixed(1)))} از ۵ · {fa(rating.count)} امتیاز
    </span>
  ) : (
    <span className="muted">{empty}</span>
  );
}

function RatingStars({ value }) {
  return (
    <span
      className="rating-stars"
      dir="ltr"
      role="img"
      aria-label={`امتیاز ${fa(value)} از ۵`}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <Icon
          key={i}
          name="Star"
          size={16}
          className={i < value ? "is-filled" : ""}
        />
      ))}
    </span>
  );
}

const showcaseImage = (id, slot) =>
  `/api/workspace/specialists/${encodeURIComponent(id)}/showcase/${encodeURIComponent(slot)}`;

export function ShowcaseEditor({ user, onUpdated }) {
  const [items, setItems] = useState(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api("/workspace/showcase", { signal: controller.signal })
      .then(setItems)
      .catch((e) => {
        if (!controller.signal.aborted) setStatus(e.message);
      });
    return () => controller.abort();
  }, []);
  async function change(action) {
    setBusy(true);
    setStatus("");
    try {
      setItems(await action());
      setRevision((value) => value + 1);
      onUpdated?.();
      setStatus("پروفایل کاری به‌روز شد.");
    } catch (e) {
      setStatus(e.message);
    } finally {
      setBusy(false);
    }
  }
  const next = ["1", "2", "3", "4", "5", "6"].find(
    (slot) => !items?.some((item) => item.id === slot),
  );
  function upload(slot, label) {
    return (
      <form
        className="workspace-form"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const fields = new FormData(form);
          change(async () => {
            const data = await prepareRequestImage(fields.get("image"));
            const result = await write(`/workspace/showcase/${slot}`, "PUT", {
              data,
              caption: fields.get("caption") || "",
            });
            form.reset();
            return result;
          });
        }}
      >
        <label>
          {label}
          <input
            name="image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required
            disabled={busy}
          />
        </label>
        {slot !== "avatar" && (
          <label>
            توضیح نمونه‌کار
            <input name="caption" maxLength={100} disabled={busy} />
          </label>
        )}
        <button className="button secondary" disabled={busy}>
          {busy
            ? "در حال ذخیره…"
            : slot === "avatar"
              ? "ذخیره عکس پروفایل"
              : "ذخیره نمونه‌کار"}
        </button>
      </form>
    );
  }
  return (
    <section className="workspace-tile showcase-editor">
      <h2>عکس و نمونه‌کارها</h2>
      <p>
        یک عکس پروفایل و حداکثر ۶ نمونه‌کار اضافه کنید. تصاویر نباید حاوی
        اطلاعات شخصی مشتری باشند.
      </p>
      {items && (
        <>
          {upload("avatar", "عکس پروفایل")}
          {!!items.length && (
            <div className="showcase-gallery">
              {items.map((item) => (
                <figure key={item.id}>
                  <img
                    src={`${showcaseImage(user.id, item.id)}?v=${revision}`}
                    alt={
                      item.caption ||
                      (item.id === "avatar" ? "عکس پروفایل" : "نمونه‌کار")
                    }
                  />
                  {item.caption && <figcaption>{item.caption}</figcaption>}
                  <button
                    type="button"
                    className="text-link"
                    disabled={busy}
                    onClick={() =>
                      change(() =>
                        write(`/workspace/showcase/${item.id}`, "DELETE"),
                      )
                    }
                  >
                    حذف تصویر
                  </button>
                </figure>
              ))}
            </div>
          )}
          {next ? (
            upload(next, "افزودن نمونه‌کار")
          ) : (
            <p>حداکثر ۶ نمونه‌کار ثبت شده است.</p>
          )}
        </>
      )}
      <p role="status">{status || (!items ? "در حال دریافت تصاویر…" : "")}</p>
    </section>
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
  if (!person) return <p role="status">در حال دریافت پروفایل…</p>;
  const completed = person.completedServices || [];
  const total = completed.reduce((sum, item) => sum + item.count, 0);
  const portfolio = (person.showcase || []).filter(({ id }) => id !== "avatar");
  return (
    <div className="workspace-tile specialist-public-card">
      <div className="specialist-public-heading">
        {person.avatarUrl || person.showcase?.some((item) => item.id === "avatar") ? (
          <img
            className="specialist-avatar"
            src={person.avatarUrl || showcaseImage(id, "avatar")}
            alt=""
          />
        ) : (
          <span className="specialist-avatar" aria-hidden="true">
            {person.name.trim().slice(0, 1)}
          </span>
        )}
        <div>
          <h3 dir="auto">{person.name}</h3>
          <RatingSummary rating={person} />
          <p>
            {person.city}
            {person.verified && " · مدارک تأیید شده"}
          </p>
        </div>
      </div>
      {person.bio && (
        <section className="specialist-profile-section">
          <h4>معرفی متخصص</h4>
          <p className="workspace-text">{person.bio}</p>
        </section>
      )}
      <section className="specialist-profile-section">
        <h4>تخصص‌ها</h4>
        {person.specialties.length ? (
          <ul className="specialist-skills">
            {person.specialties.map((name, index) => (
              <li key={`${name}-${index}`}>{name}</li>
            ))}
          </ul>
        ) : (
          <p className="muted">هنوز تخصصی ثبت نشده است.</p>
        )}
      </section>
      <section className="specialist-completed">
        <h4>
          کارهای انجام‌شده <span>{fa(total)}</span>
        </h4>
        {completed.length ? (
          <ul>
            {completed.map(({ name, count }, index) => (
              <li key={`${name}-${index}`}>
                <span>{name}</span>
                <strong>{fa(count)} کار</strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">هنوز کار تکمیل‌شده‌ای ثبت نشده است.</p>
        )}
      </section>
      <section className="specialist-profile-section">
        <h4>نمونه‌کارها</h4>
        {portfolio.length ? (
          <div className="showcase-gallery">
            {portfolio.map((item) => (
              <figure key={item.id}>
                <a
                  href={showcaseImage(id, item.id)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <img
                    loading="lazy"
                    src={showcaseImage(id, item.id)}
                    alt={item.caption || "نمونه‌کار متخصص"}
                  />
                </a>
                {item.caption && <figcaption>{item.caption}</figcaption>}
              </figure>
            ))}
          </div>
        ) : (
          <p className="muted">هنوز نمونه‌کاری ثبت نشده است.</p>
        )}
      </section>
      <section className="specialist-profile-section">
        <h4>نظرات مشتریان</h4>
        {!person.reviews.length && (
          <p className="muted">هنوز نظری ثبت نشده است.</p>
        )}
        {person.reviews.map((r, i) => (
          <div className="workspace-review" key={`${r.created}-${i}`}>
            <div className="review-meta">
              <RatingStars value={r.rating} />
              <time dateTime={r.created}>
                {new Date(r.created).toLocaleDateString("fa-IR")}
              </time>
            </div>
            {r.comment && <p className="workspace-text">{r.comment}</p>}
          </div>
        ))}
      </section>
    </div>
  );
}

function Conversation({ thread: summary, user, onHire, onDone, onBack }) {
  const url = `/workspace/conversations/${summary.id}`;
  const [data, setData] = useState(null);
  const thread = data?.status
    ? { ...summary, status: data.status, selected: data.selected }
    : summary;
  const [older, setOlder] = useState([]);
  const [hasOlder, setHasOlder] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [showAddress, setShowAddress] = useState(false);
  const actions = useRef(null);
  const [customerProfile, setCustomerProfile] = useState(null);
  const chatPanel = useRef(null);
  const messageList = useRef(null);
  const followMessages = useRef(true);
  useEffect(() => {
    chatPanel.current?.focus();
  }, []);
  useConversationUpdates(url, setData, setError);
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await write(url, "POST", { body: draft });
      setDraft("");
      followMessages.current = true;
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
      const list = messageList.current;
      const height = list?.scrollHeight;
      const top = list?.scrollTop;
      followMessages.current = false;
      setOlder([...previous.messages, ...messages]);
      setHasOlder(previous.hasOlder);
      if (list)
        requestAnimationFrame(() => {
          list.scrollTop = top + list.scrollHeight - height;
        });
    } catch (e) {
      setError(e.message);
    }
  }
  const customer = user.role === "customer";
  const canOffer =
    data &&
    !data.accepted &&
    ((thread.status === "open" && data.hasExchange) ||
      thread.status === "awaiting_acceptance");
  const canHire =
    data?.hasExchange && data.accepted && thread.status === "open";
  const canComplete =
    thread.selected === thread.id &&
    ["hired", "awaiting_confirmation"].includes(thread.status);
  const closeActions = () => {
    if (actions.current) actions.current.open = false;
  };
  async function runAction(action) {
    closeActions();
    setBusy(true);
    setError("");
    try {
      await action();
      setData(await api(url));
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }
  async function showCustomerProfile() {
    await runAction(async () => {
      setCustomerProfile(
        customerProfile ? null : await api(`${url}/customer-profile`),
      );
    });
  }
  return (
    <section
      className="workspace-chat"
      ref={chatPanel}
      tabIndex={-1}
      aria-label="گفتگوی خصوصی"
    >
      <header className="chat-header">
        <button
          type="button"
          className="chat-icon-button"
          aria-label="بازگشت از گفتگو"
          onClick={onBack}
        >
          <Icon name="ArrowRight" size={20} />
        </button>
        <span className="chat-avatar" aria-hidden="true">
          {Array.from(thread.partner || "؟")[0]}
        </span>
        <div className="chat-heading">
          <h3 dir="auto">{thread.partner}</h3>
          <small>
            {thread.title} ·{" "}
            {thread.status === "open" && data?.accepted
              ? "آمادهٔ شروع همکاری"
              : statusNames[thread.status]}
          </small>
        </div>
        <details
          ref={actions}
          className="chat-actions"
          onKeyDown={(event) => {
            if (event.key === "Escape" && actions.current?.open) {
              closeActions();
              actions.current.querySelector("summary")?.focus();
            }
          }}
        >
          <summary>
            <span>اقدامات</span>
            <Icon name="ChevronDown" size={16} />
          </summary>
          <div className="chat-actions-list">
            <button
              type="button"
              onClick={() => {
                if (customer) {
                  closeActions();
                  setShowProfile((open) => !open);
                } else showCustomerProfile();
              }}
            >
              <Icon name="UsersRound" size={16} />
              {customer
                ? showProfile
                  ? "بازگشت به پیام‌ها"
                  : "پروفایل متخصص"
                : customerProfile
                  ? "بستن پروفایل مشتری"
                  : "پروفایل مشتری"}
            </button>
            {data?.hasExchange && data.writable && !data.phoneShared && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(() => write(`${url}/share-phone`, "POST"))
                }
              >
                <Icon name="Phone" size={16} /> اشتراک شماره من
              </button>
            )}
            {data?.phoneShared && <p>شمارهٔ شما به اشتراک گذاشته شده است.</p>}
            {!customer && canOffer && (
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction(() => write(`${url}/accept`, "PUT"))}
              >
                <Icon name="CheckCircle2" size={16} /> اعلام آمادگی برای کار
              </button>
            )}
            {customer && canHire && (
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction(onHire)}
              >
                <Icon name="CheckCircle2" size={16} /> شروع همکاری با متخصص
              </button>
            )}
            {customer && canComplete && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("انجام این کار را تأیید می‌کنید؟"))
                    runAction(onDone);
                }}
              >
                <Icon name="CheckCircle2" size={16} /> تأیید انجام کار
              </button>
            )}
            {(data?.canReviewProfessional || data?.canRateCustomer) && (
              <button
                type="button"
                onClick={() => {
                  closeActions();
                  setShowProfile(false);
                  setShowReview((visible) => !visible);
                }}
              >
                <Icon name="Star" size={16} />{" "}
                {customer ? "ثبت نظر دربارهٔ متخصص" : "امتیاز به مشتری"}
              </button>
            )}
            {data?.address && (
              <button
                type="button"
                onClick={() => {
                  closeActions();
                  setShowProfile(false);
                  setShowAddress((visible) => !visible);
                }}
              >
                <Icon name="MapPin" size={16} />{" "}
                {showAddress ? "بستن نشانی" : "نشانی درخواست"}
              </button>
            )}
            {data && !data.hasExchange && thread.status === "open" && (
              <p>
                پس از ردوبدل شدن پیام، گزینه‌های همکاری و اشتراک شماره فعال
                می‌شوند.
              </p>
            )}
          </div>
        </details>
      </header>
      <section
        id="chat-specialist-profile"
        className="chat-profile-view"
        aria-label="پروفایل کاری متخصص"
        tabIndex={0}
        hidden={!showProfile}
      >
        {showProfile && <SpecialistCard id={thread.professional} />}
      </section>
      <div className="chat-main" hidden={showProfile}>
        {customerProfile && (
          <section className="chat-detail-panel">
            <strong>{customerProfile.name}</strong>
            <RatingSummary rating={customerProfile.rating} />
          </section>
        )}
        {showAddress && data?.address && (
          <section className="chat-detail-panel">
            <strong>نشانی درخواست</strong>
            <p>
              {data.address.city}، {data.address.street}، پلاک{" "}
              {data.address.plaque}
              {data.address.unit ? `، واحد ${data.address.unit}` : ""}
            </p>
          </section>
        )}
        {showReview && data?.canReviewProfessional && (
          <section className="chat-detail-panel">
            <ReviewForm
              onSave={async (review) => {
                await write(
                  `/workspace/requests/${thread.work}/review`,
                  "POST",
                  review,
                );
                setData(await api(url));
                setShowReview(false);
              }}
            />
          </section>
        )}
        {showReview && data?.canRateCustomer && (
          <section className="chat-detail-panel">
            <form
              className="workspace-form"
              onSubmit={(event) => {
                event.preventDefault();
                const rating = Number(
                  new FormData(event.currentTarget).get("rating"),
                );
                runAction(async () => {
                  await write(`${url}/customer-rating`, "POST", { rating });
                  setShowReview(false);
                });
              }}
            >
              <label>
                امتیاز به مشتری
                <select name="rating" defaultValue="" required>
                  <option value="" disabled>
                    انتخاب امتیاز
                  </option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {fa(n)} از ۵
                    </option>
                  ))}
                </select>
              </label>
              <button className="button secondary" disabled={busy}>
                ثبت امتیاز مشتری
              </button>
            </form>
          </section>
        )}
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
          {(hasOlder ?? data?.hasOlder) && (
            <li className="chat-list-notice">
              <button type="button" className="text-link" onClick={loadOlder}>
                پیام‌های قدیمی‌تر
              </button>
            </li>
          )}
          {messages.length === 0 && (
            <li className="chat-list-notice chat-empty">
              <Icon name="MessageCircle" size={25} />
              <p>
                {data
                  ? "برای شروع، پیام خود را بفرستید."
                  : error
                    ? "پیام‌ها دریافت نشد."
                    : "در حال دریافت پیام‌ها…"}
              </p>
            </li>
          )}
          {messages.map((m) => (
            <li key={m.id} className={m.sender === user.id ? "mine" : ""}>
              <small>
                {new Date(m.created).toLocaleTimeString("fa-IR", {
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "Asia/Tehran",
                })}
              </small>
              <p dir="auto">
                {m.body}
                {m.sharedPhone && (
                  <>
                    {" "}
                    <a
                      className="chat-phone-number"
                      href={`tel:${m.sharedPhone}`}
                    >
                      <bdi>{m.sharedPhone}</bdi>
                    </a>
                  </>
                )}
              </p>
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
            <form className="chat-composer" onSubmit={submit}>
              <textarea
                aria-label="پیام"
                placeholder="پیام خود را بنویسید…"
                dir="auto"
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={2000}
                required
              />
              <button
                className="button primary chat-icon-button"
                aria-label={busy ? "در حال ارسال پیام…" : "ارسال پیام"}
                disabled={busy || !draft.trim()}
              >
                <Icon name="ArrowLeft" size={19} />
              </button>
            </form>
          )}
        {data && !data.writable && (
          <p className="chat-feedback">این گفتگو بسته شده است.</p>
        )}
        {error && (
          <p className="error chat-feedback" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

export default function WorkWorkspace({
  catalog,
  user,
  initialService,
  requestId,
  threadId,
  view = "requests",
}) {
  const customer = user.role === "customer";
  const inbox = view === "conversations";
  const detail = !inbox && !customer && Boolean(requestId);
  const basePath = customer ? "/account" : "/professional";
  const requestsPath = `${basePath}?tab=requests`;
  const inboxPath = `${basePath}?tab=conversations`;
  const threadPath = (id) => `${inboxPath}&thread=${encodeURIComponent(id)}`;
  const {
    addresses,
    active: activeAddress,
    openPicker,
    select: selectAddress,
    loading: addressesLoading,
  } = useLocation();
  const [state, setState] = useState(null);
  const [districtFilter, setDistrictFilter] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmRequest, setConfirmRequest] = useState("");
  const [conversationError, setConversationError] = useState("");
  const [formVersion, resetForm] = useState(0);
  const [photos, setPhotos] = useState([]);
  const [uploadStatus, setUploadStatus] = useState("");
  const [district, setDistrict] = useState("");
  useEffect(() => {
    setDistrict(activeAddress?.district || "");
  }, [activeAddress?.id, activeAddress?.district]);
  const photoUrls = useRef(new Set());
  useEffect(
    () => () => photoUrls.current.forEach((url) => URL.revokeObjectURL(url)),
    [],
  );
  const load = useCallback(
    async (signal) => {
      const filters = new URLSearchParams();
      if (inbox) filters.set("view", "conversations");
      else if (detail) filters.set("request", requestId);
      else if (!customer && districtFilter)
        filters.set("district", districtFilter);
      const data = await api(`/workspace${filters.size ? `?${filters}` : ""}`, {
        signal,
      });
      if (!signal?.aborted) setState(data);
    },
    [customer, detail, districtFilter, requestId, inbox],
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
  const activeThread = inbox && state?.threads.find((t) => t.id === threadId);
  const visibleRequests = detail
    ? state?.requests.filter((work) => work.id === requestId)
    : state?.requests;
  useEffect(() => {
    setConfirmRequest("");
    setConversationError("");
  }, [requestId]);
  async function startConversation(work) {
    if (busy) return;
    setBusy(true);
    setConversationError("");
    try {
      const { id } = await write(
        `/workspace/requests/${work.id}/conversation`,
        "POST",
      );
      setConfirmRequest("");
      navigate(threadPath(id));
    } catch (e) {
      setConversationError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (activeThread)
    return (
      <Conversation
        key={activeThread.id}
        thread={activeThread}
        user={user}
        onBack={() => navigate(inboxPath)}
        onDone={async () => {
          await status(activeThread.work, "complete");
          await load();
        }}
        onHire={async () => {
          await status(activeThread.work, "hire", activeThread.id);
          await load();
        }}
      />
    );
  if (inbox)
    return (
      <div className="workspace-inbox workspace-section">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!state && !error && <p role="status">در حال دریافت گفتگوها…</p>}
        {state && threadId && <p role="status">این گفتگو در دسترس نیست.</p>}
        {state && !state.threads.length && (
          <div className="workspace-tile">
            <h2>هنوز گفتگویی شروع نشده است</h2>
            <a className="text-link" href={requestsPath}>
              رفتن به درخواست‌ها
            </a>
          </div>
        )}
        {!!state?.threads.length && (
          <nav className="workspace-threads" aria-label="فهرست گفتگوها">
            {state.threads.map((thread) => (
              <a key={thread.id} href={threadPath(thread.id)}>
                <span className="chat-avatar" aria-hidden="true">
                  {Array.from(thread.partner || "؟")[0]}
                </span>
                <span className="workspace-inbox-title">
                  <strong>{thread.partner}</strong>
                  <small>{thread.title}</small>
                </span>
                <small>{statusNames[thread.status]}</small>
                <Icon name="ChevronLeft" size={17} />
              </a>
            ))}
          </nav>
        )}
      </div>
    );
  return (
    <div className="workspace-section">
      {customer ? (
        <form
          key={formVersion}
          className="workspace-form request-compose"
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            act(async () => {
              try {
                if (photos.length) setUploadStatus("در حال آماده‌سازی تصاویر…");
                values.images = await Promise.all(
                  photos.map((photo) => prepareRequestImage(photo.file)),
                );
                setUploadStatus("در حال ثبت درخواست و ارسال تصاویر…");
                await write("/workspace/requests", "POST", values);
                photos.forEach((photo) => {
                  URL.revokeObjectURL(photo.preview);
                  photoUrls.current.delete(photo.preview);
                });
                setPhotos([]);
                resetForm((v) => v + 1);
              } finally {
                setUploadStatus("");
              }
            });
          }}
        >
          <div className="request-compose-heading">
            <span className="request-compose-icon">
              <Icon name="ClipboardList" size={22} />
            </span>
            <div>
              <h3>انتشار درخواست جدید</h3>
              <p>
                خدمت و مشکل خود را توضیح دهید تا متخصص‌های مرتبط آن را ببینند.
              </p>
            </div>
          </div>
          <div className="request-compose-grid">
            <div className="request-compose-fields">
              <label>
                عنوان کار
                <input
                  name="title"
                  placeholder="مثلاً تعمیر یخچال"
                  minLength={4}
                  maxLength={100}
                  required
                />
              </label>
              <div className="workspace-pair">
                <ServicePicker
                  services={catalog.services}
                  categories={catalog.categories}
                  initialService={initialService}
                />
              </div>
              <label>
                شرح کار
                <textarea
                  name="description"
                  placeholder="مشکل و جزئیاتی که متخصص باید بداند را بنویسید"
                  minLength={10}
                  maxLength={1500}
                  rows={5}
                  required
                />
              </label>
            </div>
            <div className="request-compose-fields request-compose-side">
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
                <label>
                  منطقه شهرداری {activeAddress.city}
                  <select
                    name="district"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                  >
                    <option value="">انتخاب منطقه</option>
                    {(cityDistricts[activeAddress.city] || []).map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                  <small>
                    منطقه نشانی را بررسی کنید؛ بر اساس موقعیت نقشه به‌طور خودکار
                    تعیین نمی‌شود.
                  </small>
                </label>
              )}
              {activeAddress?.id && (
                <small>
                  {activeAddress.street}، پلاک {activeAddress.plaque}
                  {activeAddress.unit ? `، واحد ${activeAddress.unit}` : ""}
                </small>
              )}
              <button
                type="button"
                className="text-link request-add-address"
                onClick={() =>
                  openPicker(
                    activeAddress?.id
                      ? { edit: activeAddress }
                      : { mode: "new" },
                  )
                }
              >
                {activeAddress?.id
                  ? "ویرایش نشانی روی نقشه"
                  : "افزودن نشانی روی نقشه"}
              </button>
              <div className="request-upload">
                <strong>
                  تصویر مشکل <small>اختیاری</small>
                </strong>
                <p>برای توضیح بهتر، تا ۳ تصویر اضافه کنید.</p>
                <label className="request-upload-control">
                  <Icon name="Upload" size={20} />
                  <span>انتخاب تصویر</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={busy}
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = "";
                      if (
                        photos.length + files.length > 3 ||
                        files.some(
                          (f) =>
                            !["image/jpeg", "image/png", "image/webp"].includes(
                              f.type,
                            ) || f.size > 10 * 1024 * 1024,
                        )
                      ) {
                        setError(
                          "حداکثر ۳ تصویر JPG، PNG یا WebP تا حجم ۱۰ مگابایت انتخاب کنید.",
                        );
                        return;
                      }
                      setError("");
                      setPhotos((current) => [
                        ...current,
                        ...files.map((file) => {
                          const preview = URL.createObjectURL(file);
                          photoUrls.current.add(preview);
                          return { file, preview };
                        }),
                      ]);
                    }}
                  />
                </label>
                {uploadStatus && (
                  <div className="request-upload-progress" role="status">
                    <span>{uploadStatus}</span>
                    <progress aria-label={uploadStatus} />
                  </div>
                )}
                {!!photos.length && !uploadStatus && (
                  <small className="request-upload-ready">
                    تصاویر آماده‌اند و هنگام ثبت درخواست ارسال می‌شوند.
                  </small>
                )}
                {!!photos.length && (
                  <div className="request-previews">
                    {photos.map((photo, index) => (
                      <div key={photo.preview}>
                        <img
                          src={photo.preview}
                          alt={`پیش‌نمایش تصویر ${fa(index + 1)}`}
                        />
                        <button
                          type="button"
                          aria-label={`حذف تصویر ${fa(index + 1)}`}
                          onClick={() => {
                            URL.revokeObjectURL(photo.preview);
                            photoUrls.current.delete(photo.preview);
                            setPhotos((current) =>
                              current.filter((item) => item !== photo),
                            );
                          }}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="request-compose-footer">
            <small>
              عنوان، شهر، شرح و تصاویر برای متخصص‌های مرتبط قابل مشاهده است.
              شماره تماس و نشانی دقیق را در شرح یا تصویر وارد نکنید.
            </small>
            <button
              className="button primary"
              disabled={busy || !activeAddress?.id}
            >
              {busy ? "در حال ثبت درخواست…" : "ثبت درخواست"}
            </button>
          </div>
        </form>
      ) : (
        !detail && (
          <>
            <div className="request-district-filter">
              <label>
                منطقه درخواست
                <select
                  value={districtFilter}
                  onChange={(event) => {
                    setState(null);
                    setError("");
                    setDistrictFilter(event.target.value);
                  }}
                >
                  <option value="">همه مناطق تهران</option>
                  {cityDistricts[serviceCity].map((area) => (
                    <option key={area}>{area}</option>
                  ))}
                </select>
              </label>
              <p>درخواست‌های مرتبط با تخصص شما در تهران</p>
            </div>
          </>
        )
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
        <div
          className={detail ? "workspace-request-page" : "workspace-section"}
        >
          <section className="workspace-section">
            {detail ? (
              <a className="text-link request-back" href={requestsPath}>
                <Icon name="ArrowRight" size={17} /> بازگشت به درخواست‌های مرتبط
              </a>
            ) : (
              <h3>
                {customer
                  ? "درخواست‌های من"
                  : "کارهای در انتظار مرتبط با تخصص من"}
              </h3>
            )}
            {!visibleRequests.length && (
              <p>
                {detail
                  ? "این درخواست دیگر در فهرست درخواست‌های مرتبط شما در دسترس نیست."
                  : "درخواستی برای نمایش وجود ندارد."}
              </p>
            )}
            {visibleRequests.map((w) =>
              !customer ? (
                <article
                  className={
                    detail
                      ? "workspace-tile request-detail-card"
                      : "workspace-tile specialist-request"
                  }
                  key={w.id}
                >
                  {!detail ? (
                    <a
                      className="specialist-request-link"
                      href={`${requestsPath}&request=${encodeURIComponent(w.id)}`}
                    >
                      <span className="specialist-request-heading">
                        <strong>{w.title}</strong>
                        <small>
                          {w.serviceName} · {w.city}
                          {w.district ? ` · ${w.district}` : ""}
                        </small>
                        <RatingSummary
                          rating={w.customerRating}
                          empty="مشتری هنوز امتیازی ندارد"
                        />
                      </span>
                      <span className="specialist-request-view">
                        مشاهده جزئیات <Icon name="ChevronLeft" size={17} />
                      </span>
                    </a>
                  ) : (
                    <div className="request-detail-content">
                      <header>
                        <p className="request-detail-status">
                          {statusNames[w.status]}
                        </p>
                        <h2>{w.title}</h2>
                        <dl className="request-detail-facts">
                          <div>
                            <dt>خدمت</dt>
                            <dd>{w.serviceName}</dd>
                          </div>
                          <div>
                            <dt>شهر</dt>
                            <dd>{w.city}</dd>
                          </div>
                          <div>
                            <dt>منطقه</dt>
                            <dd>{w.district || "ثبت نشده"}</dd>
                          </div>
                          <div>
                            <dt>امتیاز مشتری</dt>
                            <dd>
                              <RatingSummary rating={w.customerRating} />
                            </dd>
                          </div>
                        </dl>
                      </header>
                      <h3>شرح درخواست</h3>
                      <p className="workspace-text">{w.description}</p>
                      <RequestImages work={w} />
                      {state.threads.some((thread) => thread.work === w.id) ? (
                        <button
                          type="button"
                          className="button secondary"
                          onClick={() =>
                            navigate(
                              threadPath(
                                state.threads.find(
                                  (thread) => thread.work === w.id,
                                ).id,
                              ),
                            )
                          }
                        >
                          ادامه گفتگو
                        </button>
                      ) : confirmRequest === w.id ? (
                        <div
                          className="conversation-confirm"
                          role="group"
                          aria-label="تأیید هزینه شروع گفتگو"
                        >
                          <strong>تأیید شروع گفتگو</strong>
                          <p>
                            با تأیید شما، ۱۰٬۰۰۰ تومان از کیف پولتان کسر می‌شود
                            و می‌توانید با مشتری گفتگو کنید. برای این درخواست
                            فقط یک بار هزینه پرداخت می‌کنید.
                          </p>
                          {conversationError && (
                            <p className="error" role="alert">
                              {conversationError}
                            </p>
                          )}
                          {conversationError.includes("موجودی کیف پول") && (
                            <a
                              className="text-link"
                              href="/professional?tab=wallet"
                            >
                              شارژ کیف پول
                            </a>
                          )}
                          <div className="workspace-actions">
                            <button
                              type="button"
                              className="button primary"
                              disabled={busy}
                              onClick={() => startConversation(w)}
                            >
                              {busy
                                ? "در حال شروع گفتگو…"
                                : "تأیید و شروع گفتگو"}
                            </button>
                            <button
                              type="button"
                              className="button secondary"
                              disabled={busy}
                              onClick={() => {
                                setConfirmRequest("");
                                setConversationError("");
                              }}
                            >
                              انصراف
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="button primary"
                          disabled={busy}
                          onClick={() => {
                            setConversationError("");
                            setConfirmRequest(w.id);
                          }}
                        >
                          ارسال پیام
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ) : (
                <article className="workspace-tile" key={w.id}>
                  <h4>{w.title}</h4>
                  <small>
                    {w.serviceName} · {w.city}
                    {w.district ? ` · ${w.district}` : ""} ·{" "}
                    {statusNames[w.status]}
                  </small>
                  <p className="workspace-text">{w.description}</p>
                  <RequestImages work={w} />
                  {customer && w.status === "open" && !w.district && (
                    <LegacyRequestDistrict
                      work={w}
                      busy={busy}
                      onSave={(area) =>
                        act(() =>
                          write(`/workspace/requests/${w.id}/district`, "PUT", {
                            district: area,
                          }),
                        )
                      }
                    />
                  )}
                  {customer && w.address && (
                    <p className="workspace-address">
                      <Icon name="MapPin" size={16} /> {w.address.title} ·{" "}
                      {w.address.city}، {w.address.street}، پلاک{" "}
                      {w.address.plaque}
                      {w.address.unit ? `، واحد ${w.address.unit}` : ""}
                    </p>
                  )}
                  {customer &&
                    [
                      "open",
                      "awaiting_acceptance",
                      "hired",
                      "awaiting_confirmation",
                    ].includes(w.status) && (
                      <div className="workspace-actions">
                        {w.selected && (
                          <a
                            className="button primary"
                            href={threadPath(w.selected)}
                          >
                            ادامه در گفتگو
                          </a>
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
              ),
            )}
          </section>
        </div>
      )}
    </div>
  );
}

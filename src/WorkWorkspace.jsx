import React, { useCallback, useEffect, useRef, useState } from "react";
import { api, fa } from "./lib";
import { Icon } from "./ui";
import { ServicePicker } from "./SpecialistProfile";
import { useLocation } from "./Location";
import { cityDistricts } from "../shared/districts";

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
      setActive(id);
      try {
        await load();
      } catch {
        setError("گفتگو ایجاد شد؛ برای نمایش آن صفحه را دوباره بارگذاری کنید.");
      }
    } catch (e) {
      setConversationError(e.message);
    } finally {
      setBusy(false);
    }
  }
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
        <>
          <label className="workspace-form">
            شهر
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">شهر فعالیت من</option>
              {catalog.cities.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <p>
            فقط درخواست‌های مطابق تخصص، شهر و مناطق کاری شما نمایش داده می‌شوند.{" "}
            <a className="text-link" href="/professional?tab=specialties">
              تنظیم مناطق و تخصص‌ها
            </a>
          </p>
        </>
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
            {state.requests.map((w) =>
              !customer ? (
                <details
                  className="workspace-tile specialist-request"
                  key={w.id}
                  onToggle={(event) => {
                    if (!event.currentTarget.open && confirmRequest === w.id) {
                      setConfirmRequest("");
                      setConversationError("");
                    }
                  }}
                >
                  <summary>
                    <span className="specialist-request-heading">
                      <strong>{w.title}</strong>
                      <small>
                        {w.serviceName} · {w.city}
                        {w.district ? ` · ${w.district}` : ""}
                      </small>
                    </span>
                    <span className="specialist-request-view">
                      مشاهده جزئیات <Icon name="ChevronDown" size={17} />
                    </span>
                  </summary>
                  <div className="specialist-request-details">
                    <strong>شرح درخواست</strong>
                    <p className="workspace-text">{w.description}</p>
                    <RequestImages work={w} />
                    {state.threads.some((thread) => thread.work === w.id) ? (
                      <button
                        type="button"
                        className="button secondary"
                        onClick={() =>
                          setActive(
                            state.threads.find((thread) => thread.work === w.id)
                              .id,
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
                          با تأیید شما، ۱۰٬۰۰۰ تومان از کیف پولتان کسر می‌شود و
                          می‌توانید با مشتری گفتگو کنید. برای این درخواست فقط یک
                          بار هزینه پرداخت می‌کنید.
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
                            {busy ? "در حال شروع گفتگو…" : "تأیید و شروع گفتگو"}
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
                </details>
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
              ),
            )}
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

import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  ArrowUpLeft,
  MapPin,
  ClipboardList,
  Search,
  ArrowLeft,
  BadgeCheck,
  Check,
  ShieldCheck,
  Wallet,
  Headphones,
  CalendarCheck,
  ArrowDownLeft,
  LayoutGrid,
  Sparkles,
  Wrench,
  Hammer,
  Truck,
  Heart,
  Sprout,
  Wind,
  Armchair,
  Droplets,
  Zap,
  Star,
  ClipboardPen,
  UsersRound,
  Coffee,
  Plus,
  HeartHandshake,
  X,
} from "lucide-react";
import "./style.css";
const fa = (n) => new Intl.NumberFormat("fa-IR").format(n);
const icons = {
  House,
  ArrowUpLeft,
  MapPin,
  ClipboardList,
  Search,
  ArrowLeft,
  BadgeCheck,
  Check,
  ShieldCheck,
  Wallet,
  Headphones,
  CalendarCheck,
  ArrowDownLeft,
  LayoutGrid,
  Sparkles,
  Wrench,
  Hammer,
  Truck,
  Heart,
  Sprout,
  Wind,
  Armchair,
  Droplets,
  Zap,
  Star,
  ClipboardPen,
  UsersRound,
  Coffee,
  Plus,
  HeartHandshake,
  X,
};
function Icon({ name, size = 22, ...props }) {
  const C = icons[name] || Wrench;
  return <C size={size} strokeWidth={1.65} {...props} />;
}
function App() {
  const [catalog, setCatalog] = useState(null),
    [loadError, setLoadError] = useState(false),
    [category, setCategory] = useState("all"),
    [query, setQuery] = useState(""),
    [city, setCity] = useState("تهران"),
    [booking, setBooking] = useState(null),
    [sent, setSent] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [info, setInfo] = useState(null);
  const dialog = useRef(null),
    lastFocus = useRef(null);
  const load = () => {
    setLoadError(false);
    fetch("/api/services")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setCatalog)
      .catch(() => setLoadError(true));
  };
  useEffect(load, []);
  useEffect(() => {
    if (booking || info) {
      lastFocus.current = document.activeElement;
      dialog.current?.showModal();
    } else {
      dialog.current?.close();
      lastFocus.current?.focus();
    }
  }, [booking, info]);
  const close = () => {
    setBooking(null);
    setInfo(null);
    setSent(null);
    setError("");
  };
  const goServices = () =>
    document.getElementById("services").scrollIntoView({ behavior: "smooth" });
  const filtered = catalog?.services.filter(
    (s) =>
      (category === "all" || s.category === category) &&
      `${s.name} ${s.description}`.includes(query.trim()),
  );
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(e.currentTarget));
    data.phone = data.phone.replace(/[۰-۹]/g, (c) => "۰۱۲۳۴۵۶۷۸۹".indexOf(c));
    try {
      const r = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, service: booking.id, city }),
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.error);
      setSent(result.id);
    } catch (e) {
      setError(
        e.message === "Failed to fetch"
          ? "ارتباط برقرار نشد. دوباره تلاش کنید."
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="announcement">
        از کارهای کوچک تا تغییرهای بزرگ؛ کنار خانه‌تان هستیم.{" "}
        <span>
          با خیال راحت بسپارید <Icon name="ArrowUpLeft" size={14} />
        </span>
      </div>
      <header className="header wrap">
        <a className="brand" href="#" aria-label="خانه‌یار، صفحه اصلی">
          <span className="brand-icon">
            <Icon name="House" size={25} />
          </span>
          خانه‌یار<span className="brand-dot">.</span>
        </a>
        <nav aria-label="منوی اصلی">
          <a href="#services">خدمات ما</a>
          <a href="#how">چطور کار می‌کند؟</a>
          <a href="#why">چرا خانه‌یار؟</a>
        </nav>
        <div className="header-actions">
          <label className="city">
            <Icon name="MapPin" size={18} />
            <select
              aria-label="شهر شما"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            >
              {["تهران", "کرج", "اصفهان", "شیراز", "مشهد"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <button className="outline" onClick={() => setInfo("orders")}>
            <Icon name="ClipboardList" size={17} /> پیگیری درخواست
          </button>
        </div>
      </header>
      <main>
        <section className="hero wrap">
          <div className="hero-copy">
            <div className="eyebrow">
              <span /> برای خانه‌ای که دوستش دارید
            </div>
            <h1>
              کارهای خانه،
              <br />
              دستِ آدم{" "}
              <span className="underlined">
                کاربلد
                <svg viewBox="0 0 230 14">
                  <path d="M3 10 Q100 -2 225 6" />
                </svg>
              </span>
            </h1>
            <p>
              از نظافت و تعمیرات تا اسباب‌کشی؛ متخصص مورد نیازتان را پیدا کنید و
              با خیال راحت به کارهای خودتان برسید.
            </p>
            <form
              className="search"
              onSubmit={(e) => {
                e.preventDefault();
                setCategory("all");
                goServices();
              }}
            >
              <Icon name="Search" />
              <input
                aria-label="جستجوی خدمات"
                placeholder="چه کاری برای خانه‌تان انجام دهیم؟"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button className="primary" type="submit">
                پیدا کن <Icon name="ArrowLeft" size={18} />
              </button>
            </form>
            <div className="suggestions">
              پر جستجو:{" "}
              {["نظافت منزل", "مبل‌شویی", "کولر"].map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setQuery(s);
                    setCategory("all");
                    goServices();
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="hero-note">
              <span className="mini-avatars">
                <img src="/images/avatar1.jpg" alt="" />
                <img src="/images/avatar2.jpg" alt="" />
                <img src="/images/avatar3.jpg" alt="" />
              </span>
              <div>
                <div className="stars">★★★★★</div>
                <small>یک شروع مطمئن برای خانه شما</small>
              </div>
            </div>
          </div>
          <div className="hero-art">
            <div className="photo-frame">
              <img
                className="hero-photo"
                src="/images/hero.jpg"
                alt="فضای روشن و آرام یک خانه با مبل سبز و گیاهان"
              />
              <div className="photo-caption">
                <span>خانه، جای آرامش است.</span>
                <small>بقیه‌اش را به کاربلدها بسپارید.</small>
              </div>
            </div>
            <div className="floating verified">
              <span className="icon-disc">
                <Icon name="BadgeCheck" size={25} />
              </span>
              <div>
                <strong>آدم‌های کاربلد</strong>
                <small>انتخاب آگاهانه، با دیدن امتیازها</small>
              </div>
            </div>
            <div className="floating task">
              <span className="check">
                <Icon name="Check" size={18} />
              </span>
              <div>
                <strong>یک کار کمتر، یک خیال راحت‌تر</strong>
                <small>وقت بیشتری برای خودتان داشته باشید</small>
              </div>
            </div>
            <span className="art-ring" />
            <span className="art-dot" />
          </div>
        </section>
        <div className="trust-strip wrap">
          <div>
            <Icon name="ShieldCheck" />
            <span>انتخاب متخصص با اطمینان</span>
          </div>
          <div>
            <Icon name="Wallet" />
            <span>هزینه روشن، قبل از شروع</span>
          </div>
          <div>
            <Icon name="Headphones" />
            <span>همراهی در تمام مراحل</span>
          </div>
          <div>
            <Icon name="CalendarCheck" />
            <span>در زمان مناسب شما</span>
          </div>
        </div>
        <section id="services" className="services wrap">
          <div className="section-top">
            <div>
              <div className="eyebrow">یک راه‌حل برای هر گوشه خانه</div>
              <h2>امروز چه کمکی نیاز دارید؟</h2>
            </div>
            <span className="section-aside">
              خدمات خانه، یک‌جا و در دسترس{" "}
              <Icon name="ArrowDownLeft" size={20} />
            </span>
          </div>
          <div className="categories" aria-label="دسته‌بندی خدمات">
            {catalog?.categories.map((c) => (
              <button
                key={c.id}
                className={category === c.id ? "active" : ""}
                onClick={() => {
                  setCategory(c.id);
                  setQuery("");
                }}
                aria-pressed={category === c.id}
              >
                <span>
                  <Icon name={c.icon} size={25} />
                </span>
                {c.name}
              </button>
            ))}
          </div>
          <div className="results-heading">
            <h3>
              {query
                ? `نتیجه جستجو برای «${query}»`
                : category === "all"
                  ? "خدمات پرطرفدار"
                  : catalog?.categories.find((c) => c.id === category)?.name}
            </h3>
            <span>
              {filtered ? `${fa(filtered.length)} خدمت برای شما` : ""}
            </span>
          </div>
          {loadError ? (
            <div className="empty">
              دریافت خدمات ممکن نشد. <button onClick={load}>تلاش دوباره</button>
            </div>
          ) : !catalog ? (
            <div className="empty" role="status">
              در حال دریافت خدمات…
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty">
              خدمتی با این نام پیدا نشد.
              <button
                onClick={() => {
                  setQuery("");
                  setCategory("all");
                }}
              >
                نمایش همه خدمات
              </button>
            </div>
          ) : (
            <div className="service-grid">
              {filtered.map((s) => (
                <article className="service-card" key={s.id}>
                  <button
                    className="card-image"
                    onClick={() => setBooking(s)}
                    aria-label={`درخواست ${s.name}`}
                  >
                    <img
                      src={`/images/${s.image}.jpg`}
                      alt={s.name}
                      loading="lazy"
                    />
                    {s.tag && (
                      <span
                        className={"tag " + (s.id === "ac" ? "season" : "")}
                      >
                        {s.tag}
                      </span>
                    )}
                    <span className="image-arrow">
                      <Icon name="ArrowUpLeft" size={20} />
                    </span>
                  </button>
                  <div className="card-body">
                    <div className="card-title">
                      <h3>
                        <button onClick={() => setBooking(s)}>{s.name}</button>
                      </h3>
                      <span className="rating">
                        <Icon name="Star" size={14} />
                        {s.rating} <small>({s.reviews})</small>
                      </span>
                    </div>
                    <p>{s.description}</p>
                    <div className="card-bottom">
                      <span>
                        شروع از <strong>{fa(s.price)}</strong>{" "}
                        <small>تومان</small>
                      </span>
                      <button
                        onClick={() => setBooking(s)}
                        aria-label={`ثبت درخواست ${s.name}`}
                      >
                        <Icon name="ArrowLeft" size={20} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
        <section id="how" className="how wrap">
          <div className="how-intro">
            <div className="eyebrow">به سادگیِ یک، دو، سه</div>
            <h2>
              از «باید انجامش بدم»
              <br />
              تا «انجام شد!»
            </h2>
            <p>کارهای خانه را از فهرست نگرانی‌هایتان خط بزنید.</p>
            <button className="text-button" onClick={goServices}>
              شروع اولین درخواست <Icon name="ArrowLeft" size={18} />
            </button>
          </div>
          <div className="steps">
            {[
              [
                "ClipboardPen",
                "۰۱",
                "کارتان را بگویید",
                "خدمت مورد نیاز و زمان مناسب‌تان را انتخاب کنید.",
              ],
              [
                "UsersRound",
                "۰۲",
                "با متخصص هماهنگ کنید",
                "جزئیات کار و هزینه را پیش از شروع بررسی کنید.",
              ],
              [
                "Coffee",
                "۰۳",
                "به زندگی‌تان برسید",
                "کار را بسپارید و از نتیجه لذت ببرید.",
              ],
            ].map(([icon, n, title, text]) => (
              <div className="step" key={n}>
                <div className="step-head">
                  <span className="step-icon">
                    <Icon name={icon} size={29} />
                  </span>
                  <span className="step-number">{n}</span>
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </section>
        <section id="why" className="why wrap">
          <div>
            <span className="eyebrow">حس خوبِ سپردن به کاربلد</span>
            <h2>خانه شما، برای ما مهم است.</h2>
            <p>
              با بررسی جزئیات خدمات و ثبت درخواست، اولین قدم را برای رسیدگی به
              خانه بردارید.
            </p>
          </div>
          <button className="primary" onClick={goServices}>
            پیدا کردن خدمت <Icon name="ArrowLeft" size={18} />
          </button>
          <Icon name="House" size={160} className="why-house" />
        </section>
        <section className="faq wrap">
          <div>
            <div className="eyebrow">قبل از شروع</div>
            <h2>شاید سؤال شما هم باشد</h2>
          </div>
          <div>
            {[
              [
                "چطور می‌توانم درخواست ثبت کنم؟",
                "خدمت را انتخاب کنید، مشخصات و زمان مورد نظرتان را وارد کنید و کد پیگیری را نگه دارید. این نسخه، نمونه نمایشی است و درخواست برای متخصص واقعی ارسال نمی‌شود.",
              ],
              [
                "هزینه خدمات چطور محاسبه می‌شود؟",
                "مبلغ نمایش داده‌شده، قیمت شروع نمونه است. در یک سرویس واقعی، هزینه نهایی بر اساس جزئیات کار با متخصص هماهنگ می‌شود.",
              ],
              [
                "این خدمات در چه شهرهایی در دسترس است؟",
                "در این قالب می‌توانید تهران، کرج، اصفهان، شیراز و مشهد را انتخاب کنید. اطلاعات خدمات و امتیازها برای نمایش قابلیت‌های پروژه هستند.",
              ],
            ].map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Icon name="Plus" size={18} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap footer-main">
          <div>
            <a className="brand" href="#">
              <span className="brand-icon">
                <Icon name="House" size={25} />
              </span>
              خانه‌یار.
            </a>
            <p>کمک‌حال خانه، همراه زندگی.</p>
          </div>
          <div>
            <strong>دسترسی سریع</strong>
            <a href="#services">خدمات خانه</a>
            <a href="#how">راهنمای ثبت درخواست</a>
          </div>
          <div>
            <strong>آشنایی بیشتر</strong>
            <a href="#why">درباره خانه‌یار</a>
            <button onClick={() => setInfo("about")}>درباره این پروژه</button>
          </div>
          <div className="footer-note">
            <Icon name="HeartHandshake" size={28} />
            <span>
              با دقت ساخته شده،
              <br />
              برای آرامش خانه.
            </span>
          </div>
        </div>
        <div className="wrap footer-bottom">
          <span>خانه‌یار © {fa(1405)} — نمونه‌کار طراحی و توسعه وب</span>
          <span>الهام‌گرفته از نیازهای واقعی خانه‌های ایرانی</span>
        </div>
      </footer>
      <dialog
        ref={dialog}
        onCancel={close}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <button className="close" onClick={close} aria-label="بستن">
          <Icon name="X" />
        </button>
        {booking ? (
          sent ? (
            <div className="success">
              <span className="success-icon">
                <Icon name="Check" size={35} />
              </span>
              <h2>درخواست شما ثبت شد</h2>
              <p>
                درخواست نمونه برای «{booking.name}» در {city} ذخیره شد. این نسخه
                به ارائه‌دهنده واقعی متصل نیست.
              </p>
              <label>کد پیگیری</label>
              <code>{sent}</code>
              <button className="primary" onClick={close}>
                بسیار خوب
              </button>
            </div>
          ) : (
            <>
              <span className="eyebrow">قدم اول برای یک خیال راحت</span>
              <h2>درخواست {booking.name}</h2>
              <p className="modal-sub">
                {city} · شروع از {fa(booking.price)} تومان
              </p>
              <form onSubmit={submit} className="booking-form">
                <label>
                  نام و نام خانوادگی
                  <input
                    name="name"
                    required
                    minLength={3}
                    maxLength={100}
                    autoComplete="name"
                    placeholder="نام شما"
                  />
                </label>
                <label>
                  شماره موبایل
                  <input
                    name="phone"
                    required
                    inputMode="tel"
                    autoComplete="tel"
                    dir="ltr"
                    pattern="[0-9۰-۹]{11}"
                    placeholder="09123456789"
                  />
                </label>
                <label>
                  تاریخ مورد نظر
                  <input
                    name="date"
                    type="date"
                    required
                    min={new Date().toLocaleDateString("en-CA", {
                      timeZone: "Asia/Tehran",
                    })}
                  />
                </label>
                <label>
                  نشانی و توضیحات
                  <textarea
                    name="address"
                    required
                    minLength={10}
                    maxLength={500}
                    placeholder="محله، خیابان و جزئیات کار"
                    rows={3}
                  />
                </label>
                <p className="demo-note">
                  این یک پروژه نمونه‌کار است. برای آزمایش، اطلاعات فرضی وارد
                  کنید.
                </p>
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
                <button className="primary" disabled={busy}>
                  {busy ? "در حال ثبت…" : "ثبت درخواست"}
                  <Icon name="ArrowLeft" size={18} />
                </button>
              </form>
            </>
          )
        ) : info === "orders" ? (
          <>
            <h2>پیگیری درخواست</h2>
            <p>
              پس از ثبت درخواست، کد پیگیری نمایش داده می‌شود. در این نسخه
              نمایشی، درخواست‌ها در پایگاه داده محلی ذخیره می‌شوند و اعزام متخصص
              انجام نمی‌شود.
            </p>
            <button
              className="primary"
              onClick={() => {
                close();
                goServices();
              }}
            >
              مشاهده خدمات
            </button>
          </>
        ) : (
          <>
            <h2>درباره این پروژه</h2>
            <p>
              خانه‌یار یک قالب مستقل بازار خدمات منزل با React، Express و SQLite
              است. نام‌ها، قیمت‌ها و امتیازها داده‌های نمایشی‌اند و این پروژه
              وابستگی به آچاره یا سنجاق ندارد.
            </p>
          </>
        )}
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);

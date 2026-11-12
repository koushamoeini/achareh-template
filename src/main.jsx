import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import Header from "./Header";
import Home from "./Home";
import Catalog from "./Catalog";
import Detail from "./Detail";
import Checkout from "./Checkout";
import Orders from "./Orders";
import Info from "./Info";
import { Brand, Empty, Icon, Loading } from "./ui";
import { api, readSaved, writeSaved } from "./lib";
import "./style.css";
function App() {
  const [catalog, setCatalog] = useState(null),
    [error, setError] = useState(""),
    [route, setRoute] = useState(window.location.hash.slice(1) || "/"),
    [city, setCityState] = useState(() => readSaved("khaneyar-city", "تهران")),
    [favorites, setFavorites] = useState(() =>
      readSaved("khaneyar-favorites", []),
    );
  const [path, search = ""] = route.split("?"),
    params = new URLSearchParams(search),
    [page, id] = path.split("/").filter(Boolean);
  const load = () => {
    setError("");
    api("/services")
      .then(setCatalog)
      .catch(() => setError("خدمات دریافت نشد. اتصال به سرور را بررسی کنید."));
  };
  useEffect(load, []);
  useEffect(() => {
    const change = () => {
      setRoute(window.location.hash.slice(1) || "/");
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    const title = catalog?.services.find((s) => s.id === id)?.name;
    document.title = `${title || { services: "همه خدمات", orders: "سفارش‌های من", saved: "ذخیره‌ها", help: "راهنمای سفارش", "payment-result": "نتیجه پرداخت" }[page] || "خدمات خانه و زندگی"} | خانه‌یار`;
  }, [page, id, catalog]);
  const setCity = (value) => {
    setCityState(value);
    writeSaved("khaneyar-city", value);
  };
  const toggleFavorite = (id) =>
    setFavorites((old) => {
      const next = old.includes(id)
        ? old.filter((x) => x !== id)
        : [...old, id];
      writeSaved("khaneyar-favorites", next);
      return next;
    });
  const shared = { catalog, city, favorites, toggleFavorite };
  let content;
  if (error)
    content = (
      <div className="container">
        <Empty icon="AlertCircle" title={error}>
          <button className="button primary" onClick={load}>
            تلاش دوباره
          </button>
        </Empty>
      </div>
    );
  else if (!catalog) content = <Loading />;
  else if (!page) content = <Home {...shared} />;
  else if (page === "services" || page === "saved")
    content = <Catalog {...shared} params={params} saved={page === "saved"} />;
  else if (page === "service")
    content = (
      <Detail {...shared} service={catalog.services.find((s) => s.id === id)} />
    );
  else if (page === "booking")
    content = (
      <Checkout
        key={id}
        {...shared}
        setCity={setCity}
        service={catalog.services.find((s) => s.id === id)}
      />
    );
  else if (page === "orders" || page === "payment-result")
    content = (
      <Orders key={route} params={params} result={page === "payment-result"} />
    );
  else content = <Info page={page} id={id} />;
  return (
    <>
      <a
        href="#main-content"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-content").focus();
        }}
      >
        رفتن به محتوای اصلی
      </a>
      <Header catalog={catalog} city={city} setCity={setCity} route={route} />
      <main id="main-content" tabIndex={-1}>
        {content}
      </main>
      <footer className="site-footer">
        <div className="container footer-top">
          <Brand />
          <button
            className="button secondary back-top"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            بازگشت به بالا
            <Icon name="ArrowUp" size={16} />
          </button>
        </div>
        <div className="container footer-grid">
          <div className="footer-about">
            <h2>کارهای خانه، کمی ساده‌تر.</h2>
            <p>
              خدمت مورد نیازتان را پیدا کنید، هزینه و شرایط را ببینید و زمان
              مناسب‌تان را انتخاب کنید.
            </p>
            <span className="footer-demo">
              پروژه نمونه‌کار؛ خدمات و پرداخت آزمایشی
            </span>
          </div>
          <div>
            <h3>خانه‌یار</h3>
            <a href="#/about">درباره ما</a>
            <a href="#/help">راهنمای سفارش</a>
            <a href="#/terms">شرایط و حریم خصوصی</a>
          </div>
          <div>
            <h3>دسترسی سریع</h3>
            <a href="#/services">همه خدمات</a>
            <a href="#/orders">سفارش‌های من</a>
            <a href="#/saved">خدمات ذخیره‌شده</a>
          </div>
          <div className="footer-payment">
            <h3>پرداخت آزمایشی</h3>
            <div>
              <span className="zarinpal-mark">Z</span>
              <strong>
                زرین‌پال <small>Sandbox</small>
              </strong>
            </div>
            <p>
              بدون برداشت وجه واقعی.
              <br />
              اطلاعات کارت در خانه‌یار دریافت نمی‌شود.
            </p>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>خانه‌یار · نمونه‌کار مستقل بازار خدمات منزل</span>
          <span>طراحی و توسعه برای وب فارسی</span>
        </div>
      </footer>
      <nav className="mobile-bottom-nav" aria-label="ناوبری موبایل">
        {[
          ["/", "House", "خانه"],
          ["/services", "LayoutGrid", "خدمات"],
          ["/orders", "ClipboardList", "سفارش‌ها"],
          ["/saved", "Bookmark", "ذخیره‌ها"],
        ].map(([href, icon, label]) => (
          <a
            className={
              (href === "/" ? !page : path.startsWith(href)) ? "active" : ""
            }
            href={`#${href}`}
            key={href}
          >
            <Icon name={icon} size={21} />
            <span>{label}</span>
          </a>
        ))}
      </nav>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);

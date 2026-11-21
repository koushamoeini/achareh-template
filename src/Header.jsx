import React, { useEffect, useRef, useState } from "react";
import { Brand, Icon } from "./ui";
import { catalogLink, normalize, navigate } from "./lib";
import { useAuth } from "./Auth";
import { useLocation } from "./Location";
import ThemeToggle from "./ThemeToggle";
export default function Header({ catalog, city, setCity, route }) {
  const { user, loading } = useAuth();
  const { active: deliveryAddress, openPicker } = useLocation();
  const [open, setOpen] = useState(false),
    [active, setActive] = useState("clean"),
    [query, setQuery] = useState(""),
    [focused, setFocused] = useState(false);
  const menu = useRef(null),
    search = useRef(null),
    trigger = useRef(null);
  useEffect(() => {
    setOpen(false);
    setFocused(false);
    setQuery("");
  }, [route]);
  useEffect(() => {
    const outside = (e) => {
      if (!menu.current?.contains(e.target)) setOpen(false);
      if (!search.current?.contains(e.target)) setFocused(false);
    };
    const esc = (e) => {
      if (e.key === "Escape") {
        if (menu.current?.contains(document.activeElement))
          trigger.current?.focus();
        setOpen(false);
        setFocused(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  const suggestions =
    catalog?.services
      .filter((s) =>
        normalize(`${s.name} ${s.summary || ""}`).includes(normalize(query)),
      )
      .slice(0, 6) || [];
  const categories = catalog?.categories.filter((c) => c.id !== "all") || [];
  const current = categories.find((c) => c.id === active);
  return (
    <div className="site-header">
      <div className="utility-bar">
        <div className="container">
          <span>خانه‌یار، بازار خدمات خانه</span>
          <div>
            <a href="/help">راهنمای سفارش</a>
            <a href="/about">درباره ما</a>
            <span className="sandbox-label">نسخه نمایشی · پرداخت آزمایشی</span>
          </div>
        </div>
      </div>
      <header className="header-main container">
        <Brand />
        <div className="header-search" ref={search}>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              navigate(catalogLink("all", query));
              setFocused(false);
            }}
          >
            <Icon name="Search" />
            <input
              aria-label="جستجو در خدمات"
              placeholder="جستجوی تخصص؛ مثلاً تعمیر موبایل یا طراحی سایت"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setFocused(true);
              }}
              onFocus={() => setFocused(true)}
              autoComplete="off"
            />
            <kbd>جستجو</kbd>
          </form>
          {focused && (
            <div className="search-popover">
              <span className="popover-label">
                {query ? "خدمات مرتبط" : "بیشتر جستجو شده"}
              </span>
              {suggestions.length ? (
                suggestions.map((s) => (
                  <a key={s.id} href={`/service/${s.id}`}>
                    <Icon name={s.icon} />
                    <span>{s.name}</span>
                    <Icon name="ChevronLeft" size={15} />
                  </a>
                ))
              ) : (
                <p>نتیجه‌ای پیدا نشد. عبارت دیگری را امتحان کنید.</p>
              )}
              <a className="all-results" href={catalogLink("all", query)}>
                دیدن همه نتایج <Icon name="ArrowLeft" size={16} />
              </a>
            </div>
          )}
        </div>
        <div className="header-account">
          <ThemeToggle />
          <a
            className="login-link"
            href={user?.role === "professional" ? "/professional" : "/account"}
          >
            <Icon name="UsersRound" size={18} />
            <span>
              {loading
                ? "حساب کاربری"
                : user?.role === "professional"
                  ? "پنل متخصص"
                  : user
                    ? "حساب من"
                    : "ورود / ثبت‌نام"}
            </span>
          </a>
          <a
            href="/saved"
            className="icon-button desktop-saved"
            aria-label="خدمات ذخیره‌شده"
          >
            <Icon name="Bookmark" />
          </a>
          {user?.role !== "professional" && (
            <a className="orders-link" href="/orders">
              <Icon name="ClipboardList" /> سفارش‌های من
            </a>
          )}
        </div>
      </header>
      <div className="nav-border">
        <div className="main-nav container">
          <div className="mega-wrapper" ref={menu}>
            <button
              ref={trigger}
              className={`category-trigger ${open ? "selected" : ""}`}
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              aria-controls="mega-menu"
            >
              <Icon name="Menu" /> دسته‌بندی خدمات{" "}
              <Icon name="ChevronDown" size={14} />
            </button>
            {open && (
              <div id="mega-menu" className="mega-menu">
                <div
                  className="mega-categories"
                  role="tablist"
                  aria-label="دسته‌های خدمات"
                  aria-orientation="vertical"
                >
                  {categories.map((c, i) => (
                    <button
                      role="tab"
                      id={`tab-${c.id}`}
                      aria-controls="mega-panel"
                      aria-selected={active === c.id}
                      key={c.id}
                      onMouseEnter={() => setActive(c.id)}
                      onFocus={() => setActive(c.id)}
                      onClick={() => setActive(c.id)}
                      onKeyDown={(e) => {
                        if (["ArrowDown", "ArrowUp"].includes(e.key)) {
                          e.preventDefault();
                          const next =
                            (i +
                              (e.key === "ArrowDown" ? 1 : -1) +
                              categories.length) %
                            categories.length;
                          document
                            .getElementById(`tab-${categories[next].id}`)
                            ?.focus();
                        }
                      }}
                    >
                      <Icon name={c.icon} />
                      {c.name}
                      <Icon name="ChevronLeft" size={14} />
                    </button>
                  ))}
                </div>
                <div
                  className="mega-panel"
                  id="mega-panel"
                  role="tabpanel"
                  aria-labelledby={`tab-${active}`}
                >
                  <a className="mega-title" href={catalogLink(active)}>
                    همه خدمات {current?.name}
                    <Icon name="ArrowLeft" size={17} />
                  </a>
                  <div className="mega-service-links">
                    {catalog?.services
                      .filter((s) => s.category === active)
                      .map((s) => (
                        <a key={s.id} href={`/service/${s.id}`}>
                          <Icon name={s.icon} />
                          <span>
                            {s.name}
                            <small>{s.summary || s.description}</small>
                          </span>
                          <Icon name="ChevronLeft" size={14} />
                        </a>
                      ))}
                  </div>
                  <div className="mega-foot">
                    <Icon name="Info" size={17} /> جزئیات و هزینه هر خدمت را پیش
                    از ثبت سفارش ببینید.
                  </div>
                </div>
              </div>
            )}
          </div>
          <nav aria-label="منوی اصلی">
            <a href={catalogLink("clean")}>نظافت منزل</a>
            <a href={catalogLink("repair")}>تعمیرات لوازم</a>
            <a href={catalogLink("install")}>تأسیسات</a>
            <a href="/help">پرسش‌های متداول</a>
          </nav>
          {user?.role !== "professional" && (
            <button
              className={`header-location ${deliveryAddress ? "has-address" : ""}`}
              onClick={() => openPicker()}
              aria-label={
                deliveryAddress
                  ? `تغییر نشانی: ${deliveryAddress.city}، ${deliveryAddress.street}`
                  : "انتخاب موقعیت و نشانی دریافت خدمات"
              }
            >
              <Icon name="MapPin" size={20} />
              <span>
                <small>
                  {deliveryAddress
                    ? "خدمات برای این نشانی"
                    : "شهر و نشانی دریافت خدمات"}
                </small>
                <strong>
                  {deliveryAddress
                    ? `${deliveryAddress.title || "نشانی من"} · ${deliveryAddress.city}`
                    : `${city}؛ انتخاب نشانی`}
                </strong>
              </span>
              <Icon name="ChevronDown" size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

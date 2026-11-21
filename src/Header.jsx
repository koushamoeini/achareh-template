import React, { useEffect, useRef, useState } from "react";
import { Brand, Icon } from "./ui";
import { catalogLink, normalize, navigate } from "./lib";
import { servicePath } from "../shared/service-routes";
import { useAuth } from "./Auth";
import { useLocation } from "./Location";
import ThemeToggle from "./ThemeToggle";
export default function Header({ catalog, route }) {
  const { user, loading } = useAuth();
  const { city, active: address, openPicker } = useLocation();
  const addressCity = address?.city || city || "تهران";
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
    <header className="site-header marketplace-header">
      <div className="header-main container">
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
            <button
              className="header-search-submit"
              type="submit"
              aria-label="اجرای جستجو"
            >
              <Icon name="Search" size={19} />
            </button>
            <input
              aria-label="جستجو در خدمات"
              placeholder="جستجو در خدمات"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setFocused(true);
              }}
              onFocus={() => setFocused(true)}
              autoComplete="off"
            />
          </form>
          {focused && (
            <div className="search-popover">
              <span className="popover-label">
                {query ? "خدمات مرتبط" : "خدمات پیشنهادی"}
              </span>
              {suggestions.length ? (
                suggestions.map((s) => (
                  <a key={s.id} href={servicePath(s.id)}>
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
          <a
            className="orders-link"
            href="/orders"
            aria-label={
              user?.role === "professional" ? "سوابق کارهای من" : "سفارش‌های من"
            }
            title={
              user?.role === "professional" ? "سوابق کارهای من" : "سفارش‌های من"
            }
          >
            <Icon name="ClipboardList" />
          </a>
        </div>
      </div>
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
                        <a key={s.id} href={servicePath(s.id)}>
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
            <a href={catalogLink("clean")}>
              <Icon name="Sparkles" size={16} /> نظافت منزل
            </a>
            <a href={catalogLink("repair")}>
              <Icon name="Wrench" size={16} /> تعمیر لوازم
            </a>
            <a href={catalogLink("install")}>
              <Icon name="Droplets" size={16} /> لوله‌کشی
            </a>
            <a href={catalogLink("decor")}>
              <Icon name="Hammer" size={16} /> نقاشی و دکوراسیون
            </a>
            <a href="/help">
              <Icon name="Info" size={16} /> راهنمای سفارش
            </a>
          </nav>
          {user?.role !== "professional" && (
            <button
              type="button"
              className="header-address-control"
              onClick={() => openPicker()}
              aria-haspopup="dialog"
              aria-label={
                address
                  ? `تغییر نشانی، ${addressCity}، ${address.street}، پلاک ${address.plaque}`
                  : `انتخاب نشانی در ${addressCity}`
              }
            >
              <span className="header-address-icon">
                <Icon name="MapPin" size={19} />
              </span>
              <span className="header-address-copy">
                <strong>{addressCity}</strong>
                <small>
                  {address
                    ? `${address.street}، پلاک ${address.plaque}`
                    : "انتخاب نشانی"}
                </small>
              </span>
              <Icon name="ChevronDown" size={14} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

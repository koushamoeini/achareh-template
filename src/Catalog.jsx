import React, { useState } from "react";
import { Breadcrumb, Empty, Icon } from "./ui";
import { catalogLink, fa, normalize } from "./lib";
import ServiceCard from "./ServiceCard";
import { useLocation } from "./Location";
export default function Catalog({
  catalog,
  params,
  city,
  favorites,
  toggleFavorite,
  saved = false,
}) {
  const { active, nearby, openPicker } = useLocation();
  const [sort, setSort] = useState("popular"),
    [filterOpen, setFilterOpen] = useState(false);
  const category = params.get("category") || "all",
    query = params.get("q") || "";
  const title = saved
    ? "خدمات ذخیره‌شده"
    : query
      ? `جستجو برای «${query}»`
      : catalog.categories.find((c) => c.id === category)?.name || "همه خدمات";
  let services = catalog.services.filter(
    (s) =>
      (saved
        ? favorites.includes(s.id)
        : category === "all" || s.category === category) &&
      normalize(`${s.name} ${s.summary}`).includes(normalize(query)),
  );
  const nearbyOnly =
    params.get("nearby") === "1" && nearby?.scope === "coverage";
  if (nearbyOnly) {
    const ids = new Set(
      nearby.groups.flatMap((g) => g.services.map((s) => s.id)),
    );
    services = services.filter((s) => ids.has(s.id));
  }
  if (sort === "cheap" || sort === "expensive")
    services.sort((a, b) => {
      if (a.price == null || b.price == null)
        return Number(a.price == null) - Number(b.price == null);
      return sort === "cheap" ? a.price - b.price : b.price - a.price;
    });
  return (
    <div className="container page-content">
      <Breadcrumb items={[[title]]} />
      <div className="page-title">
        <div>
          <h1>{title}</h1>
          <p>
            {fa(services.length)} خدمت در {city}{" "}
            {saved ? "· ذخیره‌شده در همین مرورگر" : ""}
          </p>
        </div>
        <button
          className="button secondary mobile-filter"
          onClick={() => setFilterOpen(!filterOpen)}
          aria-expanded={filterOpen}
        >
          <Icon name="SlidersHorizontal" size={17} /> دسته‌بندی‌ها
        </button>
      </div>
      <div className="catalog-layout">
        {active && (
          <div className="catalog-location-strip">
            <Icon name="MapPin" size={18} />
            <span>
              {active.title || "نشانی من"} · {active.city}{" "}
              {nearbyOnly ? "· متخصص دارای پوشش این نشانی" : ""}
            </span>
            <button className="text-link" onClick={() => openPicker()}>
              تغییر نشانی
            </button>
          </div>
        )}
        <aside
          className={`catalog-sidebar ${filterOpen ? "filters-open" : ""}`}
        >
          <h2>دسته‌بندی خدمات</h2>
          {catalog.categories.map((c) => (
            <a
              href={catalogLink(c.id, query)}
              className={!saved && category === c.id ? "active" : ""}
              key={c.id}
            >
              <Icon name={c.icon} size={18} />
              {c.name}
              <small>
                {fa(
                  c.id === "all"
                    ? catalog.services.length
                    : catalog.services.filter((s) => s.category === c.id)
                        .length,
                )}
              </small>
            </a>
          ))}
          <div className="sidebar-note">
            <Icon name="Info" size={19} />
            <p>
              قیمت‌های نمایش‌داده‌شده، مبلغ شروع خدمات در این نسخه نمایشی هستند.
            </p>
          </div>
        </aside>
        <div className="catalog-results">
          <div className="sort-bar">
            <span>
              <Icon name="SlidersHorizontal" size={16} /> مرتب‌سازی:
            </span>
            <select
              aria-label="مرتب‌سازی خدمات"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="popular">پیشنهاد خانه‌یار</option>
              <option value="cheap">کمترین قیمت</option>
              <option value="expensive">بیشترین قیمت</option>
            </select>
            {query && (
              <a className="clear-search" href={catalogLink(category)}>
                حذف جستجو <Icon name="X" size={14} />
              </a>
            )}
          </div>
          {services.length ? (
            <div className="catalog-grid">
              {services.map((s) => (
                <ServiceCard
                  key={s.id}
                  service={s}
                  favorites={favorites}
                  toggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          ) : (
            <Empty
              icon={saved ? "Bookmark" : "Search"}
              title={saved ? "هنوز خدمتی ذخیره نکرده‌اید" : "خدمتی پیدا نشد"}
            >
              <p>
                {saved
                  ? "با زدن نشان روی کارت خدمات، آن‌ها را برای بعد نگه دارید."
                  : "عبارت کوتاه‌تری جستجو کنید یا دسته‌بندی دیگری انتخاب کنید."}
              </p>
              <a className="button primary" href={catalogLink()}>
                مشاهده همه خدمات
              </a>
            </Empty>
          )}
        </div>
      </div>
    </div>
  );
}

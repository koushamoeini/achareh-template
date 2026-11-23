import React, { useState } from "react";
import { Breadcrumb, Empty, Icon } from "./ui";
import { catalogLink, fa, normalize } from "./lib";
import ServiceCard from "./ServiceCard";
import { useLocation } from "./Location";
import { catalogCategories, matchesCategory } from "../shared/service-routes";

const pageSize = 24;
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
  const current = catalogCategories(catalog.categories).find(
    (c) => c.id === category,
  );
  const parent = catalog.categories.find((c) =>
    c.subcategories?.some((sub) => sub.id === category),
  );
  const title = saved
    ? "خدمات ذخیره‌شده"
    : query
      ? `جستجو برای «${query}»`
      : current?.name || "همه خدمات";
  let services = catalog.services.filter(
    (s) =>
      (saved ? favorites.includes(s.id) : matchesCategory(s, category)) &&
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
  const pageCount = Math.ceil(services.length / pageSize);
  const requestedPage = Number(params.get("page"));
  const page = Number.isSafeInteger(requestedPage)
    ? Math.max(1, Math.min(pageCount, requestedPage))
    : 1;
  function pageLink(value) {
    const url = new URL(
      saved ? "/saved" : catalogLink(category, query, nearbyOnly),
      "https://local.invalid",
    );
    if (value > 1) url.searchParams.set("page", value);
    return url.pathname + url.search;
  }
  return (
    <div className="container page-content">
      <Breadcrumb
        items={[
          ...(parent ? [[parent.name, catalogLink(parent.id)]] : []),
          [title],
        ]}
      />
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
          {!saved && (parent || current)?.subcategories && (
            <nav
              className="catalog-subcategories"
              aria-label="زیرگروه‌های خدمات"
            >
              <h3>زیرگروه‌ها</h3>
              {(parent || current).subcategories.map((sub) => (
                <a
                  href={catalogLink(sub.id, query, nearbyOnly)}
                  key={sub.id}
                  aria-current={category === sub.id ? "page" : undefined}
                >
                  <Icon name={sub.icon} size={16} />
                  <span>{sub.name}</span>
                  <small>{fa(sub.count)}</small>
                </a>
              ))}
            </nav>
          )}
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
              {services
                .slice((page - 1) * pageSize, page * pageSize)
                .map((s) => (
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
              title={
                saved
                  ? "هنوز خدمتی ذخیره نکرده‌اید"
                  : current?.count === 0
                    ? "فهرست خدمات این زیرگروه در حال تکمیل است"
                    : "خدمتی پیدا نشد"
              }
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
          {pageCount > 1 && (
            <nav className="catalog-pagination" aria-label="صفحه‌های خدمات">
              {page > 1 && (
                <a className="button secondary" href={pageLink(page - 1)}>
                  صفحه قبل
                </a>
              )}
              <span>
                صفحه {fa(page)} از {fa(pageCount)}
              </span>
              {page < pageCount && (
                <a className="button secondary" href={pageLink(page + 1)}>
                  صفحه بعد
                </a>
              )}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}

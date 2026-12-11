import React from "react";
import { Icon } from "../shared/ui";
import { catalogLink, fa } from "../shared/lib";
import ServiceCard from "./ServiceCard";
import SponsoredAds from "../admin/SponsoredAds";
import HomeHero from "./HomeHero";
import { homePhotoFor } from "./home-service-photos";
import { HomeBlog } from "./Blog";
export function ServiceRow({
  title,
  subtitle,
  services,
  link,
  favorites,
  toggleFavorite,
}) {
  const ref = React.useRef(null);
  return (
    <section className="service-section">
      <div className="section-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="row-actions">
          {link && (
            <a className="text-link" href={link}>
              مشاهده همه <Icon name="ChevronLeft" size={15} />
            </a>
          )}
          <button
            className="round-button"
            onClick={() =>
              ref.current?.scrollBy({ left: 320, behavior: "smooth" })
            }
            aria-label="خدمات قبلی"
          >
            <Icon name="ArrowRight" size={17} />
          </button>
          <button
            className="round-button"
            onClick={() =>
              ref.current?.scrollBy({ left: -320, behavior: "smooth" })
            }
            aria-label="خدمات بعدی"
          >
            <Icon name="ArrowLeft" size={17} />
          </button>
        </div>
      </div>
      <div className="service-rail" ref={ref}>
        {services.map((s) => (
          <ServiceCard
            key={s.id}
            service={s}
            favorites={favorites}
            toggleFavorite={toggleFavorite}
            homePhotography
          />
        ))}
      </div>
    </section>
  );
}
function CategoryRail({ categories, services }) {
  const rail = React.useRef(null);
  const [edges, setEdges] = React.useState({ start: true, end: false });
  function updateEdges() {
    const el = rail.current;
    if (!el) return;
    const offset = Math.abs(el.scrollLeft);
    const start = offset < 2;
    const end = el.scrollWidth - el.clientWidth - offset < 2;
    setEdges((previous) =>
      previous.start === start && previous.end === end
        ? previous
        : { start, end },
    );
  }
  React.useEffect(() => {
    updateEdges();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateEdges);
      return () => window.removeEventListener("resize", updateEdges);
    }
    const observer = new ResizeObserver(updateEdges);
    observer.observe(rail.current);
    return () => observer.disconnect();
  }, []);
  function scroll(direction) {
    const el = rail.current;
    const behavior = window.matchMedia?.("(prefers-reduced-motion: reduce)")
      .matches
      ? "instant"
      : "smooth";
    el.scrollBy({
      left: direction * Math.max(112, el.clientWidth * 0.65),
      behavior,
    });
  }
  return (
    <section
      className="home-category-section category-carousel"
      aria-labelledby="home-category-title"
    >
      <div className="category-carousel-intro">
        <span className="category-carousel-mark">
          <Icon name="LayoutGrid" size={31} />
        </span>
        <h2 id="home-category-title">دسته‌بندی خدمات</h2>
        <a className="category-carousel-link" href={catalogLink()}>
          همه دسته‌ها <Icon name="ChevronLeft" size={16} />
        </a>
      </div>
      <div className="category-carousel-window">
        <div
          ref={rail}
          id="home-category-rail"
          className="category-shortcuts"
          onScroll={updateEdges}
        >
          {categories
            .filter((c) => c.id !== "all")
            .map((c) => (
              <a key={c.id} href={catalogLink(c.id)}>
                <span className={`shortcut-icon category-${c.id}`}>
                  <Icon name={c.icon} size={31} />
                </span>
                <strong>{c.name}</strong>
                <small>
                  {fa(services.filter((s) => s.category === c.id).length)} خدمت
                </small>
              </a>
            ))}
        </div>
        {!(edges.start && edges.end) && (
          <>
            <button
              type="button"
              className="round-button category-carousel-arrow category-carousel-right"
              aria-label="حرکت دسته‌بندی‌ها به راست"
              aria-controls="home-category-rail"
              disabled={edges.start}
              onClick={() => scroll(1)}
            >
              <Icon name="ChevronRight" size={17} />
            </button>
            <button
              type="button"
              className="round-button category-carousel-arrow category-carousel-left"
              aria-label="حرکت دسته‌بندی‌ها به چپ"
              aria-controls="home-category-rail"
              disabled={edges.end}
              onClick={() => scroll(-1)}
            >
              <Icon name="ChevronLeft" size={17} />
            </button>
          </>
        )}
      </div>
    </section>
  );
}
export default function Home({ catalog, favorites, toggleFavorite, posts }) {
  const shared = { favorites, toggleFavorite };
  const featuredSpecialties = [
    "woodwork",
    "painting",
    "masonry",
    "mobile-repair",
    "computer-repair",
    "web-development",
  ]
    .map((category) =>
      catalog.services.find(
        (service) =>
          service.subcategory === category && homePhotoFor(service.id),
      ),
    )
    .filter(Boolean);
  return (
    <>
      <div className="container home-page">
        <HomeHero catalog={catalog} />
        <CategoryRail
          categories={catalog.categories}
          services={catalog.services}
        />
        {featuredSpecialties.length > 0 && (
          <ServiceRow
            title="از تعمیر موبایل تا بازسازی"
            services={featuredSpecialties}
            link={catalogLink()}
            {...shared}
          />
        )}
        <ServiceRow
          title="خدمات خانه"
          services={catalog.services
            .filter(
              (s) =>
                homePhotoFor(s.id) &&
                !featuredSpecialties.some((featured) => featured.id === s.id) &&
                ["building", "cleaning"].includes(s.category),
            )
            .slice(0, 6)}
          link={catalogLink()}
          {...shared}
        />

        <ServiceRow
          title="این روزها به کار می‌آید"
          services={["heating", "plumbing", "electric", "washer", "lights"]
            .map((id) => catalog.services.find((s) => s.id === id))
            .filter(Boolean)}
          link={catalogLink("appliance-repair")}
          {...shared}
        />
        <HomeBlog posts={posts} />
        <section className="service-promises">
          {[
            [
              "ReceiptText",
              "هزینه را قبل از سفارش ببین",
              "هزینه و جزئیات انجام کار را مستقیماً با متخصص هماهنگ کنید.",
            ],
            [
              "CalendarCheck",
              "زمان مراجعه را خودت انتخاب کن",
              "روز و بازه زمانی را موقع ثبت درخواست تعیین کن.",
            ],
            [
              "ClipboardList",
              "سفارشت را گم نکن",
              "پیگیری و رسید پرداخت در سفارش‌های من.",
            ],
          ].map(([icon, title, text]) => (
            <div key={icon}>
              <Icon name={icon} size={29} />
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </section>
        <section className="home-specialist-callout">
          <div>
            <h2>متخصص هستید؟</h2>
            <p>تخصصتان را ثبت کنید و درخواست‌های مرتبط با کارتان را ببینید.</p>
          </div>
          <a className="button primary" href="/professional?mode=register">
            ثبت‌نام متخصص <Icon name="ArrowLeft" size={18} />
          </a>
        </section>
        <SponsoredAds />
      </div>
    </>
  );
}

import React from "react";
import { Icon } from "./ui";
import { catalogLink, fa } from "./lib";
import ServiceCard from "./ServiceCard";
import NearbyServices from "./NearbyServices";
import { useAuth } from "./Auth";
import { useLocation } from "./Location";
import SponsoredAds from "./SponsoredAds";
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
export default function Home({ catalog, favorites, toggleFavorite }) {
  const { user } = useAuth();
  const { active } = useLocation();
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
        (service) => service.subcategory === category && service.image,
      ),
    )
    .filter(Boolean);
  return (
    <>
      <div className="container home-page">
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-hero-copy">
            <h1 id="home-title">چه کاری دارید؟</h1>
            <p>
              برای تعمیرات، نظافت، بازسازی یا کارهای دیجیتال، خدمت مورد نیازتان
              را پیدا کنید.
            </p>
            <a className="button home-hero-action" href={catalogLink()}>
              مشاهده همه خدمات <Icon name="ArrowLeft" size={19} />
            </a>
          </div>
          <img
            src="/images/home-workshop.jpg"
            alt="آچار، چکش و متر روی سطح چوبی"
            fetchPriority="high"
            width="1200"
            height="900"
          />
        </section>
        <SponsoredAds />
        <CategoryRail
          categories={catalog.categories}
          services={catalog.services}
        />
        {user?.role !== "professional" && active && (
          <NearbyServices {...shared} />
        )}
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
              (s) => s.image && ["building", "cleaning"].includes(s.category),
            )
            .slice(0, 6)}
          link={catalogLink()}
          {...shared}
        />
        <section className="offer-banner">
          <div className="offer-ticket">
            <Icon name="TicketPercent" size={34} />
          </div>
          <div>
            <h2>۱۰٪ تخفیف سفارش آزمایشی</h2>
            <p>تا سقف ۱۰۰ هزار تومان</p>
          </div>
          <div className="coupon-preview">
            <small>کد تخفیف در مرحله رزرو</small>
            <strong dir="ltr">KHANE10</strong>
          </div>
          <a href={catalogLink()} className="text-link">
            انتخاب خدمت <Icon name="ArrowLeft" size={17} />
          </a>
        </section>
        <ServiceRow
          title="این روزها به کار می‌آید"
          services={["heating", "plumbing", "electric", "washer", "lights"]
            .map((id) => catalog.services.find((s) => s.id === id))
            .filter(Boolean)}
          link={catalogLink("appliance-repair")}
          {...shared}
        />
        <section className="practical-guides">
          <div className="section-heading">
            <div>
              <h2>قبل از اینکه سفارش بدهی</h2>
              <p>چند نکته برای انتخاب درست و هزینه کمتر</p>
            </div>
            <a href="/help" className="text-link">
              راهنمای خدمات <Icon name="ChevronLeft" size={15} />
            </a>
          </div>
          <div className="guide-grid">
            <a href="/guide/clean">
              <img
                src="/images/cleaning.jpg"
                alt="لوازم نظافت"
                loading="lazy"
              />
              <div>
                <span>راهنمای نظافت</span>
                <h3>برای نظافت منزل چند ساعت زمان لازم است؟</h3>
                <small>
                  ۳ دقیقه مطالعه <Icon name="ArrowUpLeft" size={16} />
                </small>
              </div>
            </a>
            <a href="/guide/sofa">
              <img
                src="/images/sofa.jpg"
                alt="مبل پارچه‌ای در اتاق نشیمن"
                loading="lazy"
              />
              <div>
                <span>نگهداری وسایل خانه</span>
                <h3>قبل از آمدن مبل‌شویی چه کارهایی انجام بدهیم؟</h3>
                <small>
                  ۲ دقیقه مطالعه <Icon name="ArrowUpLeft" size={16} />
                </small>
              </div>
            </a>
            <a href="/guide/pricing">
              <img
                src="/images/plumbing.jpg"
                alt="تعمیرات شیرآلات"
                loading="lazy"
              />
              <div>
                <span>هزینه و سفارش</span>
                <h3>قیمت پایه شامل چیست و چه چیزهایی جداست؟</h3>
                <small>
                  ۲ دقیقه مطالعه <Icon name="ArrowUpLeft" size={16} />
                </small>
              </div>
            </a>
          </div>
        </section>
        <section className="service-promises">
          {[
            [
              "ReceiptText",
              "هزینه را قبل از سفارش ببین",
              "جزئیات قیمت و موارد خارج از خدمت مشخص است.",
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
      </div>
    </>
  );
}

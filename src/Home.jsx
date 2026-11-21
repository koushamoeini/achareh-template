import React from "react";
import { Icon } from "./ui";
import { catalogLink, fa } from "./lib";
import ServiceCard from "./ServiceCard";
import NearbyServices from "./NearbyServices";
import { useAuth } from "./Auth";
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
export default function Home({ catalog, city, favorites, toggleFavorite }) {
  const { user } = useAuth();
  const shared = { favorites, toggleFavorite };
  const featuredSpecialties = [
    "carpentry",
    "decor",
    "masonry",
    "mobile",
    "computer",
    "digital",
  ]
    .map((category) =>
      catalog.services.find((service) => service.category === category),
    )
    .filter(Boolean);
  return (
    <>
      <div className="container home-page">
        <section className="home-intro">
          <div>
            <h1>برای هر کار، تخصص مورد نیازت را پیدا کن.</h1>
            <p>
              از تعمیرات و خدمات خانه تا خدمات دیجیتال؛ تخصص مورد نیازت را
              انتخاب کن.
            </p>
          </div>
          <span className="location-note">
            <Icon name="MapPin" size={16} /> خدمات در {city}
          </span>
        </section>
        <section className="campaign-grid" aria-label="پیشنهادهای خانه‌یار">
          <div className="main-campaign">
            <div className="campaign-copy">
              <span className="campaign-overline">وقت رسیدگی به خانه‌ست</span>
              <h2>
                تمیزی خانه را بسپار،
                <br />
                آخر هفته‌ات را پس بگیر.
              </h2>
              <p>نظافت منزل و شست‌وشوی مبل، در زمان دلخواه شما</p>
              <a className="button dark-button" href={catalogLink("clean")}>
                انتخاب خدمات نظافت <Icon name="ArrowLeft" size={17} />
              </a>
            </div>
            <div className="campaign-photo">
              <img
                src="/images/hero.jpg"
                alt="نشیمن روشن و مرتب یک خانه"
                fetchPriority="high"
              />
            </div>
            <span className="campaign-index">خانه‌یار / خانه‌داری</span>
          </div>
          <a className="side-campaign" href="/service/heating">
            <div className="side-campaign-top">
              <span>پیش از شروع سرما</span>
              <Icon name="Wrench" size={24} />
            </div>
            <h2>
              پکیج رو روشن کردی،
              <br />
              رادیاتور گرم نشد؟
            </h2>
            <p>سرویس و عیب‌یابی سیستم گرمایش</p>
            <span className="campaign-link">
              جزئیات و ثبت سفارش <Icon name="ArrowLeft" size={17} />
            </span>
            <span className="radiator-art" aria-hidden="true">
              {Array.from({ length: 7 }, (_, i) => (
                <i key={i} />
              ))}
            </span>
          </a>
        </section>
        <section className="category-shortcuts" aria-label="انتخاب دسته خدمات">
          {catalog.categories
            .filter((c) => c.id !== "all")
            .map((c) => (
              <a key={c.id} href={catalogLink(c.id)}>
                <span className={`shortcut-icon category-${c.id}`}>
                  <Icon name={c.icon} size={31} />
                </span>
                <strong>{c.name}</strong>
                <small>
                  {fa(
                    catalog.services.filter((s) => s.category === c.id).length,
                  )}{" "}
                  خدمت
                </small>
              </a>
            ))}
          <a href={catalogLink()}>
            <span className="shortcut-icon all-shortcut">
              <Icon name="LayoutGrid" size={29} />
            </span>
            <strong>همه خدمات</strong>
            <small>مشاهده دسته‌ها</small>
          </a>
        </section>
        {user?.role !== "professional" && <NearbyServices {...shared} />}
        {featuredSpecialties.length > 0 && (
          <ServiceRow
            title="تخصص‌ها را پیدا کنید"
            services={featuredSpecialties}
            link={catalogLink()}
            {...shared}
          />
        )}
        <ServiceRow
          title="کارهایی که بیشتر می‌سپارید"
          subtitle="از نظافت خانه تا تعمیر وسیله‌ای که به آن نیاز دارید"
          services={catalog.services.slice(0, 6)}
          link={catalogLink()}
          {...shared}
        />
        <section className="offer-banner">
          <div className="offer-ticket">
            <Icon name="TicketPercent" size={34} />
          </div>
          <div>
            <h2>اولین سفارش؟ با تخفیف امتحانش کن.</h2>
            <p>۱۰٪ تخفیف خدمات، تا سقف ۱۰۰ هزار تومان</p>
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
          subtitle="رسیدگی‌های کوچک، قبل از دردسرهای بزرگ"
          services={["heating", "plumbing", "electric", "washer", "lights"].map(
            (id) => catalog.services.find((s) => s.id === id),
          )}
          link={catalogLink("repair")}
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

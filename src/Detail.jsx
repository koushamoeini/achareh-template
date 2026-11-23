import React from "react";
import { Breadcrumb, Empty, Icon } from "./ui";
import { catalogLink, money } from "./lib";
import { ServiceRow } from "./Home";
import { plumbingCopy } from "../shared/seo";
export default function Detail({
  service: s,
  catalog,
  city,
  favorites,
  toggleFavorite,
}) {
  if (!s)
    return (
      <Empty title="این خدمت پیدا نشد">
        <a href="/services" className="button primary">
          همه خدمات
        </a>
      </Empty>
    );
  const category = catalog.categories.find((c) => c.id === s.category);
  const subcategory = category.subcategories?.find(
    (sub) => sub.id === s.subcategory,
  );
  return (
    <div className="container page-content">
      <Breadcrumb
        items={[
          [category.name, catalogLink(category.id)],
          ...(subcategory
            ? [[subcategory.name, catalogLink(subcategory.id)]]
            : []),
          [s.name],
        ]}
      />
      <div className="detail-layout">
        <div className="detail-main">
          <div className="detail-cover">
            {s.image ? (
              <img src={`/images/${s.image}.jpg`} alt={s.name} />
            ) : (
              <div className={`specialty-art specialty-${s.category}`}>
                <Icon name={s.icon} size={82} />
              </div>
            )}
            <span>
              <Icon name={s.icon} size={24} /> {category.name}
            </span>
          </div>
          {s.photoCredit && (
            <p className="service-photo-credit">
              عکس{" "}
              <bdi>
                <a href={s.photoCredit.source} title={s.photoCredit.title}>
                  {s.photoCredit.author}
                </a>
              </bdi>
              {" · "}
              {s.photoCredit.licenseUrl ? (
                <a href={s.photoCredit.licenseUrl}>{s.photoCredit.license}</a>
              ) : (
                s.photoCredit.license
              )}
              {" · تغییر اندازه برای نمایش"}
            </p>
          )}
          <div className="detail-heading">
            <div>
              <h1>{s.name}</h1>
              <p>{s.summary}</p>
            </div>
            <button
              className={`button secondary ${favorites.includes(s.id) ? "is-saved" : ""}`}
              onClick={() => toggleFavorite(s.id)}
              aria-pressed={favorites.includes(s.id)}
            >
              <Icon name="Bookmark" size={18} />
              {favorites.includes(s.id) ? "ذخیره شد" : "ذخیره"}
            </button>
          </div>
          <div className="detail-facts">
            <span>
              <Icon name="Clock" size={17} /> زمان تقریبی: {s.duration}
            </span>
            {s.rating && (
              <span>
                <Icon name="Star" size={16} />
                {s.rating} <small>امتیاز نمایشی</small>
              </span>
            )}
            {!s.pricingPending && (
              <span>
                <Icon name="MapPin" size={17} />
                {city}
              </span>
            )}
          </div>
          <nav className="detail-tabs" aria-label="بخش‌های خدمت">
            <a
              href="#included"
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById("included")
                  .scrollIntoView({ behavior: "smooth" });
              }}
            >
              شرح خدمات
            </a>
            <a
              href="#service-pricing"
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById("service-pricing")
                  .scrollIntoView({ behavior: "smooth" });
              }}
            >
              هزینه و شرایط
            </a>
            <a
              href="#detail-faq"
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById("detail-faq")
                  .scrollIntoView({ behavior: "smooth" });
              }}
            >
              سؤالات متداول
            </a>
          </nav>
          <section className="detail-section" id="included">
            {s.id === "plumbing" && (
              <>
                <h2>تعمیر لوله‌کشی و رفع نشتی آب</h2>
                {plumbingCopy.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </>
            )}
            <h2>چه کارهایی انجام می‌شود؟</h2>
            <ul className="included-list">
              {s.includes.map((x) => (
                <li key={x}>
                  <Icon name="CheckCircle2" size={18} />
                  {x}
                </li>
              ))}
            </ul>
            <div className="notice">
              <Icon name="Info" size={19} />
              <div>
                <strong>قبل از مراجعه هماهنگ کنید</strong>
                <ul>
                  {s.excludes.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
          <section className="detail-section" id="service-pricing">
            <h2>هزینه {s.name}</h2>
            {s.pricingPending ? (
              <p>
                این تخصص به فهرست خدمات اضافه شده است. تعرفه و شرایط ثبت سفارش
                هنوز تعیین نشده و پرداخت آن فعلاً فعال نیست.
              </p>
            ) : (
              <>
                <p>
                  مبلغ پایه برای یک {s.unit} در نظر گرفته شده است. اگر تعداد
                  بیشتری نیاز دارید، در مرحله ثبت سفارش انتخاب کنید. هزینه قطعه
                  و کار اضافه فقط پس از هماهنگی جداگانه محاسبه می‌شود.
                </p>
                <div className="price-table">
                  <div>
                    <span>خدمت پایه · یک {s.unit}</span>
                    <strong>{money(s.price)}</strong>
                  </div>
                  <div>
                    <span>پیش‌پرداخت رزرو</span>
                    <strong>{money(50000)}</strong>
                  </div>
                  <div>
                    <span>باقی‌مانده هزینه پایه</span>
                    <strong>{money(s.price - 50000)}</strong>
                  </div>
                </div>
                <p className="fine-print">
                  پرداخت در این پروژه فقط در سندباکس زرین‌پال است. هزینه واقعی
                  دریافت و متخصص اعزام نمی‌شود.
                </p>
              </>
            )}
          </section>
          <section className="detail-section" id="detail-faq">
            <h2>سؤالات متداول</h2>
            {s.pricingPending ? (
              <details>
                <summary>
                  چرا ثبت سفارش این تخصص فعال نیست؟
                  <Icon name="Plus" size={17} />
                </summary>
                <p>
                  ابتدا باید تعرفه و شرایط ارائه این خدمت تکمیل شود. فعلاً
                  می‌توانید آن را ذخیره کنید یا تخصص‌های مرتبط را ببینید.
                </p>
              </details>
            ) : (
              <>
                <details>
                  <summary>
                    آیا قیمت نهایی با مبلغ پایه فرق دارد؟
                    <Icon name="Plus" size={17} />
                  </summary>
                  <p>
                    برای همین خدمت و تعداد انتخاب‌شده، مبلغ برآورد در خلاصه
                    سفارش مشخص است. قطعات و کارهای خارج از شرح خدمت شامل آن
                    نیستند.
                  </p>
                </details>
                <details>
                  <summary>
                    می‌توانم زمان سفارش را انتخاب کنم؟
                    <Icon name="Plus" size={17} />
                  </summary>
                  <p>
                    بله، روز و بازه مراجعه را هنگام رزرو مشخص کنید. در نسخه
                    نمایشی، این انتخاب ذخیره می‌شود و به متخصص واقعی ارسال
                    نمی‌شود.
                  </p>
                </details>
                <details>
                  <summary>
                    اگر از پرداخت منصرف شدم چه می‌شود؟
                    <Icon name="Plus" size={17} />
                  </summary>
                  <p>
                    سفارش در بخش سفارش‌های من باقی می‌ماند و می‌توانید پرداخت را
                    دوباره انجام دهید. تا پیش از پرداخت و در نبود تراکنش در
                    انتظار، امکان لغو سفارش وجود دارد.
                  </p>
                </details>
              </>
            )}
          </section>
        </div>
        <aside className="booking-summary">
          <span className="availability">
            <i />{" "}
            {s.pricingPending
              ? "تخصص ثبت‌شده در فهرست خدمات"
              : `امکان ثبت درخواست در ${city}`}
          </span>
          <h2>{s.name}</h2>
          <p>
            {s.pricingPending
              ? "تعرفه و شرایط در حال تکمیل است"
              : `هزینه پایه برای یک ${s.unit}`}
          </p>
          <div className="summary-price">
            {!s.pricingPending && <small>شروع از</small>}
            <strong>
              {s.pricingPending ? "تعرفه تعیین نشده" : money(s.price)}
            </strong>
          </div>
          {s.pricingPending ? (
            <button className="button secondary full-width" disabled>
              ثبت سفارش پس از تعیین تعرفه
            </button>
          ) : (
            <>
              <a
                href={`/booking/${s.id}`}
                className="button primary full-width"
              >
                انتخاب زمان و ثبت سفارش <Icon name="ArrowLeft" size={18} />
              </a>
              <div className="summary-feature">
                <Icon name="CalendarCheck" size={19} />
                <span>انتخاب روز و ساعت مراجعه</span>
              </div>
              <div className="summary-feature">
                <Icon name="ReceiptText" size={19} />
                <span>مشاهده ریز هزینه قبل از پرداخت</span>
              </div>
              <div className="summary-feature">
                <Icon name="CreditCard" size={19} />
                <span>پیش‌پرداخت آزمایشی با زرین‌پال</span>
              </div>
            </>
          )}
          <a href="/help" className="summary-help">
            درباره سفارش سؤال دارید؟
          </a>
        </aside>
      </div>
      <ServiceRow
        title="شاید این‌ها هم به کارتان بیاید"
        services={catalog.services.filter(
          (x) =>
            (s.subcategory
              ? x.subcategory === s.subcategory
              : x.category === s.category) && x.id !== s.id,
        )}
        favorites={favorites}
        toggleFavorite={toggleFavorite}
        link={catalogLink(s.subcategory || s.category)}
      />
    </div>
  );
}

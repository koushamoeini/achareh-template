import React from "react";
import { Breadcrumb, Empty, Icon } from "../shared/ui";
import { catalogLink, fa, money } from "../shared/lib";
import { ServiceRow } from "./Home";
import { plumbingCopy, serviceGuidance } from "../../../shared/seo";
import {
  categoryPath,
  requestPath,
  servicePath,
} from "../../../shared/service-routes";
import HomeIllustration, { illustrationFor } from "./HomeIllustration";
import SpecialtyIllustration, {
  specialtyArtwork,
} from "./SpecialtyIllustration";

function PriceTable({ service, price }) {
  return (
    <table className="service-pricing-table">
      <thead>
        <tr>
          <th scope="col">خدمت</th>
          <th scope="col">بازهٔ قیمت</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>{service}</td>
          <td>
            {price
              ? `${money(price.min)} تا ${money(price.max)}`
              : "پس از بررسی شرح کار توسط متخصص"}
          </td>
        </tr>
      </tbody>
      {price?.updated_at && (
        <tfoot>
          <tr>
            <td colSpan="2">
              به‌روزرسانی{" "}
              {new Intl.DateTimeFormat("fa-IR", {
                dateStyle: "long",
                timeZone: "UTC",
              }).format(new Date(price.updated_at))}
            </td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}
export default function Detail({
  service: s,
  catalog,
  cityPage,
  cityProfiles = [],
  favorites,
  toggleFavorite,
}) {
  if (!s)
    return (
      <Empty title="این خدمت پیدا نشد">
        <a href="/category/" className="button primary">
          همه خدمات
        </a>
      </Empty>
    );
  const category = catalog.categories.find((c) => c.id === s.category);
  const subcategory = category.subcategories?.find(
    (sub) => sub.id === s.subcategory,
  );
  const title = cityPage ? `${s.name} در ${cityPage}` : s.name;
  const cityLinks = Object.entries(catalog.activeCities || {}).filter(
    () => s.service_area === "local",
  );
  const pricingFactors =
    serviceGuidance[s.id] ||
    (s.id === "plumbing"
      ? plumbingCopy[0]
      : "هزینه به شرح کار، حجم کار و لوازم مورد نیاز بستگی دارد.");
  return (
    <div className="container page-content">
      <Breadcrumb
        items={[
          [category.name, categoryPath(category.id)],
          ...(subcategory
            ? [[subcategory.name, catalogLink(subcategory.id)]]
            : []),
          ...(cityPage ? [[s.name, servicePath(s)], [cityPage]] : [[s.name]]),
        ]}
      />
      <div className="detail-layout">
        <div className="detail-main">
          <div className="detail-cover">
            {illustrationFor(s.id) ? (
              <div className="specialty-illustration">
                <div className="specialty-illustration-image">
                  <HomeIllustration name={illustrationFor(s.id)} />
                </div>
              </div>
            ) : specialtyArtwork(s) ? (
              <SpecialtyIllustration service={s} />
            ) : (
              <div className={`specialty-art specialty-${s.category}`}>
                <Icon name={s.icon} size={82} />
              </div>
            )}
            <span>
              <Icon name={s.icon} size={24} /> {category.name}
            </span>
          </div>
          <div className="detail-heading">
            <div>
              <h1>{title}</h1>
              {!cityPage && s.summary && <p>{s.summary}</p>}
            </div>
            {toggleFavorite && (
              <button
                className={`button secondary ${favorites.includes(s.id) ? "is-saved" : ""}`}
                onClick={() => toggleFavorite(s.id)}
                aria-pressed={favorites.includes(s.id)}
              >
                <Icon name="Bookmark" size={18} />
                {favorites.includes(s.id) ? "ذخیره شد" : "ذخیره"}
              </button>
            )}
          </div>
          {cityPage ? (
            <section className="workspace-section">
              <h2>
                متخصصان {s.name} در {cityPage}
              </h2>
              {cityProfiles.length ? (
                <ul>
                  {cityProfiles.map(({ slug, name, rating }) => (
                    <li key={slug}>
                      <a href={`/pros/${slug}/`}>{name}</a>
                      {rating?.count > 0 && (
                        <span>
                          {" "}
                          · {fa(Number(rating.average.toFixed(1)))} از ۵ (
                          {fa(rating.count)} نظر)
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  در حال حاضر متخصصی برای نمایش عمومی این خدمت ثبت نشده است.
                </p>
              )}
              <h2>هزینه در {cityPage}</h2>
              <PriceTable
                service={s.name}
                price={
                  cityPage === catalog.activeCities?.tehran
                    ? s.tehran_price
                    : undefined
                }
              />
              <h2>پوشش و ثبت درخواست</h2>
              {cityPage === "تهران" && (
                <p>ثبت درخواست برای مناطق ۱ تا ۲۲ تهران امکان‌پذیر است.</p>
              )}
              <p>
                هنگام ثبت درخواست نشانی و منطقه را انتخاب کنید. متخصص‌های فعال
                همین خدمت در شهر می‌توانند درخواست را ببینند.
              </p>
              <details>
                <summary>می‌توانم منطقه و نشانی را تغییر بدهم؟</summary>
                <p>
                  بله. پیش از ثبت درخواست می‌توانید منطقه و نشانی را در فرم
                  بررسی و ویرایش کنید.
                </p>
              </details>
              <a className="text-link" href={servicePath(s)}>
                راهنمای هزینه و جزئیات {s.name}
              </a>
            </section>
          ) : (
            <section className="workspace-section">
              <h2>قیمت و راهنمای {s.name}</h2>
              <PriceTable service={s.name} price={s.public_price} />
              <h2>چه چیزهایی بر هزینه اثر می‌گذارند؟</h2>
              <p>{pricingFactors}</p>
              {s.includes?.length > 0 && (
                <>
                  <h2>شرح خدمت</h2>
                  <ul>
                    {s.includes.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </>
              )}
              <h2>سؤال‌های متداول</h2>
              <details>
                <summary>هزینهٔ قطعات و لوازم چطور مشخص می‌شود؟</summary>
                <p>
                  قبل از شروع، دربارهٔ لوازم، تأمین قطعات و هزینه‌های اضافه با
                  متخصص توافق کنید.
                </p>
              </details>
              <details>
                <summary>برای برآورد بهتر چه اطلاعاتی بدهم؟</summary>
                <p>
                  شرح و اندازهٔ کار، مشکل اصلی و در صورت امکان چند عکس مرتبط را
                  همراه درخواست بفرستید.
                </p>
              </details>
              {cityLinks.length > 0 && (
                <>
                  <h2>ثبت درخواست در شهر شما</h2>
                  <ul>
                    {cityLinks.map(([slug, name]) => (
                      <li key={slug}>
                        <a href={servicePath(s, slug)}>
                          {s.name} در {name}
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>
        <aside className="booking-summary">
          <h2>{title}</h2>
          <p>شرح کار را ثبت کنید تا متخصص‌های این خدمت بتوانند پاسخ بدهند.</p>
          <a className="button primary full-width" href={requestPath(s)}>
            ثبت درخواست این خدمت <Icon name="ArrowLeft" size={18} />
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

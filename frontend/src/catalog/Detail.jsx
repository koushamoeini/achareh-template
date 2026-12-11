import React from "react";
import { Breadcrumb, Empty, Icon } from "../shared/ui";
import { catalogLink } from "../shared/lib";
import { ServiceRow } from "./Home";
import { plumbingCopy, serviceGuidance } from "../../../shared/seo";
import HomeIllustration, { illustrationFor } from "./HomeIllustration";
import SpecialtyIllustration, {
  specialtyArtwork,
} from "./SpecialtyIllustration";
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
              <h1>{s.name}</h1>
              <p>{s.summary}</p>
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
          <div className="detail-facts">
            {!s.pricingPending && (
              <span>
                <Icon name="MapPin" size={17} />
                {city}
              </span>
            )}
          </div>
          <section className="workspace-section">
            <h2>شرح خدمت</h2>
            {s.id === "plumbing" && plumbingCopy.map((p) => <p key={p}>{p}</p>)}
            {Object.hasOwn(serviceGuidance, s.id) && (
              <p>{serviceGuidance[s.id]}</p>
            )}
            <ul>
              {s.includes.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <h2>از ثبت درخواست تا شروع کار</h2>
            <p>
              مسئله خود را توضیح دهید. متخصص‌های همین حوزه درخواست را می‌بینند و
              در گفتگو پاسخ می‌دهند. پس از پذیرش همکاری توسط هر دو طرف،
              شماره‌های تماس نمایش داده می‌شوند.
            </p>
          </section>
        </div>
        <aside className="booking-summary">
          <h2>{s.name}</h2>
          <p>
            شرح مسئله و شهر خود را ثبت کنید تا متخصص‌های این حوزه پاسخ دهند.
          </p>
          <a
            className="button primary full-width"
            href={`/account?tab=requests&service=${s.id}`}
          >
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

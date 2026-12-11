import React from "react";
import { Icon } from "../shared/ui";
import { homePhotoFor, homePhotoPath } from "./home-service-photos";
import { servicePath } from "../../../shared/service-routes";
import HomeIllustration, { illustrationFor } from "./HomeIllustration";
import SpecialtyIllustration, {
  specialtyArtwork,
} from "./SpecialtyIllustration";
export default function ServiceCard({
  service: s,
  favorites,
  toggleFavorite,
  homePhotography = false,
}) {
  return (
    <article className="service-card">
      <div className="service-photo">
        <a href={servicePath(s.id)} tabIndex={-1} aria-hidden="true">
          {homePhotography && homePhotoFor(s.id) ? (
            <img
              src={homePhotoPath(homePhotoFor(s.id))}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ) : illustrationFor(s.id) ? (
            <div className="specialty-illustration">
              <div className="specialty-illustration-image">
                <HomeIllustration name={illustrationFor(s.id)} />
              </div>
            </div>
          ) : specialtyArtwork(s) ? (
            <SpecialtyIllustration service={s} lazy />
          ) : (
            <div className={`specialty-art specialty-${s.category}`}>
              <Icon name={s.icon} size={54} />
            </div>
          )}
        </a>
        {s.tag && <span className="service-tag">{s.tag}</span>}
        {toggleFavorite && (
          <button
            className={`save-button ${favorites.includes(s.id) ? "is-saved" : ""}`}
            onClick={() => toggleFavorite(s.id)}
            aria-label={`${favorites.includes(s.id) ? "حذف از" : "افزودن به"} ذخیره‌ها: ${s.name}`}
            aria-pressed={favorites.includes(s.id)}
          >
            <Icon name="Bookmark" size={17} />
          </button>
        )}
      </div>
      <div className="service-card-content">
        <a href={servicePath(s.id)} className="service-name">
          {s.name}
        </a>
        <p aria-hidden="true" />
        <div className="service-price">
          <span>ثبت درخواست</span>
          <a href={servicePath(s.id)} aria-label={`جزئیات ${s.name}`}>
            <Icon name="ArrowLeft" size={19} />
          </a>
        </div>
      </div>
    </article>
  );
}

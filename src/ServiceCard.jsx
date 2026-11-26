import React from "react";
import { Icon } from "./ui";
import { servicePath } from "../shared/service-routes";
import HomeIllustration, { illustrationFor } from "./HomeIllustration";
export default function ServiceCard({
  service: s,
  favorites,
  toggleFavorite,
  homeIllustrations = false,
}) {
  return (
    <article className="service-card">
      <div className="service-photo">
        <a href={servicePath(s.id)} tabIndex={-1} aria-hidden="true">
          {homeIllustrations && illustrationFor(s.id) ? (
            <HomeIllustration name={illustrationFor(s.id)} />
          ) : s.image ? (
            <img src={`/images/${s.image}.jpg`} alt="" loading="lazy" />
          ) : (
            <div className={`specialty-art specialty-${s.category}`}>
              <Icon name={s.icon} size={54} />
            </div>
          )}
        </a>
        {s.tag && <span className="service-tag">{s.tag}</span>}
        <button
          className={`save-button ${favorites.includes(s.id) ? "is-saved" : ""}`}
          onClick={() => toggleFavorite(s.id)}
          aria-label={`${favorites.includes(s.id) ? "حذف از" : "افزودن به"} ذخیره‌ها: ${s.name}`}
          aria-pressed={favorites.includes(s.id)}
        >
          <Icon name="Bookmark" size={17} />
        </button>
      </div>
      <div className="service-card-content">
        <a href={servicePath(s.id)} className="service-name">
          {s.name}
        </a>
        <p>{s.summary || s.description}</p>
        <div className="service-meta">
          {s.rating && (
            <span>
              <Icon name="Star" size={13} />
              {s.rating}
              <small>امتیاز نمونه</small>
            </span>
          )}
          <span>{s.duration || "با هماهنگی شما"}</span>
        </div>
        <div className="service-price">
          <span>ثبت درخواست و گفتگو</span>
          <a href={servicePath(s.id)} aria-label={`جزئیات ${s.name}`}>
            <Icon name="ArrowLeft" size={19} />
          </a>
        </div>
      </div>
    </article>
  );
}

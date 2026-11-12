import React from "react";
import { Icon } from "./ui";
import { money } from "./lib";
export default function ServiceCard({ service: s, favorites, toggleFavorite }) {
  return (
    <article className="service-card">
      <div className="service-photo">
        <a href={`#/service/${s.id}`} tabIndex={-1} aria-hidden="true">
          <img src={`/images/${s.image}.jpg`} alt="" loading="lazy" />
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
        <a href={`#/service/${s.id}`} className="service-name">
          {s.name}
        </a>
        <p>{s.summary || s.description}</p>
        <div className="service-meta">
          <span>
            <Icon name="Star" size={13} />
            {s.rating}
            <small>امتیاز نمونه</small>
          </span>
          <span>{s.duration || "با هماهنگی شما"}</span>
        </div>
        <div className="service-price">
          <span>
            از <strong>{money(s.price)}</strong>
          </span>
          <a href={`#/service/${s.id}`} aria-label={`جزئیات ${s.name}`}>
            <Icon name="ArrowLeft" size={19} />
          </a>
        </div>
      </div>
    </article>
  );
}

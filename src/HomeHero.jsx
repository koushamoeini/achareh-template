import React, { useState } from "react";
import { Icon } from "./ui";
import { catalogLink, navigate, normalize } from "./lib";
import { servicePath } from "../shared/service-routes";
import { useLocation } from "./Location";
import { useAuth } from "./Auth";

export default function HomeHero({ catalog }) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const { city, active, openPicker } = useLocation();
  const { user } = useAuth();
  const matches = query.trim()
    ? (catalog?.services || [])
        .filter((service) =>
          normalize(`${service.name} ${service.summary || ""}`).includes(
            normalize(query),
          ),
        )
        .slice(0, 6)
    : [];
  function submit(event) {
    event.preventDefault();
    setFocused(false);
    navigate(catalogLink("all", query.trim()));
  }
  return (
    <section className="home-search-hero" aria-labelledby="home-title">
      <div className="home-search-content">
        <h1 id="home-title">به چه خدماتی نیاز دارید؟</h1>
        <div
          className="home-search-box"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setFocused(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setFocused(false);
          }}
        >
          <form
            role="search"
            aria-label="جستجوی خدمات صفحه اصلی"
            onSubmit={submit}
          >
            <Icon name="Search" size={21} />
            <input
              aria-label="جستجوی خدمت"
              placeholder="مثلاً لوله‌کشی، نظافت یا تعمیرات"
              type="search"
              value={query}
              autoComplete="off"
              onChange={(event) => {
                setQuery(event.target.value);
                setFocused(true);
              }}
              onFocus={() => setFocused(true)}
            />
            {user?.role !== "professional" && (
              <button
                className="home-search-location"
                type="button"
                aria-label="تغییر نشانی"
                onClick={() => openPicker()}
              >
                <Icon name="MapPin" size={17} />
                <span>{active?.city || city || "تهران"}</span>
              </button>
            )}
            <button className="home-search-submit" type="submit">
              جستجو
            </button>
          </form>
          {focused && query.trim() && (
            <div
              className="home-search-results"
              role="region"
              aria-label="نتایج پیشنهادی"
            >
              {matches.length ? (
                matches.map((service) => (
                  <a key={service.id} href={servicePath(service.id)}>
                    <Icon name="Search" size={16} />
                    <span>{service.name}</span>
                    <Icon name="ChevronLeft" size={15} />
                  </a>
                ))
              ) : (
                <p>خدمتی پیدا نشد؛ عبارت دیگری را امتحان کنید.</p>
              )}
              <a
                className="home-search-all"
                href={catalogLink("all", query.trim())}
              >
                دیدن همه نتایج <Icon name="ArrowLeft" size={16} />
              </a>
            </div>
          )}
        </div>
        <a className="home-search-browse" href={catalogLink()}>
          مشاهده همه خدمات <Icon name="ArrowLeft" size={16} />
        </a>
      </div>
    </section>
  );
}

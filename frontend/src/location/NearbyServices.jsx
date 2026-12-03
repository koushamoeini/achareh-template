import React, { useEffect, useState } from "react";
import { useLocation } from "./Location";
import { Icon } from "../shared/ui";
import { catalogLink, fa } from "../shared/lib";
import ServiceCard from "../catalog/ServiceCard";
export default function NearbyServices({ favorites, toggleFavorite }) {
  const { active, nearby, nearbyLoading, nearbyError, openPicker } =
      useLocation(),
    [selected, setSelected] = useState("all");
  useEffect(() => {
    setSelected("all");
  }, [active?.city, active?.latitude, active?.longitude]);
  if (!active)
    return (
      <section className="nearby-prompt">
        <span className="nearby-pin">
          <Icon name="MapPin" size={27} />
        </span>
        <div>
          <h2>خدمات را برای نشانی خودت پیدا کن</h2>
          <p>نشانی را مشخص کن تا محدوده پوشش متخصص‌ها بررسی شود.</p>
        </div>
        <button className="button secondary" onClick={() => openPicker()}>
          انتخاب نشانی <Icon name="ArrowLeft" size={17} />
        </button>
      </section>
    );
  const groups = nearby?.groups || [],
    all = groups.flatMap((g) => g.services),
    visible =
      selected === "all"
        ? all
        : groups.find((g) => g.id === selected)?.services || [],
    covered = nearby?.scope === "coverage";
  return (
    <section className="nearby-section">
      <div className="section-heading">
        <div>
          <span className="nearby-eyebrow">
            <Icon name="MapPin" size={16} />
            {active.title || "نشانی من"} · {active.city}
          </span>
          <h2>
            {covered ? "خدمات قابل ارائه در محدوده شما" : "خدمات شهر شما"}
          </h2>
          <p>
            {covered
              ? `${fa(nearby.providerCount)} متخصص با پوشش این نشانی؛ فاصله‌ها مستقیم هستند.`
              : "بررسی پوشش خدمات بر اساس نقطه انتخاب‌شده"}
          </p>
        </div>
        <button className="text-link" onClick={() => openPicker()}>
          تغییر نشانی <Icon name="ChevronLeft" size={15} />
        </button>
      </div>
      {nearbyLoading ? (
        <p className="nearby-loading" role="status">
          <Icon name="LoaderCircle" className="spin" size={19} /> در حال بررسی
          محدوده نشانی…
        </p>
      ) : nearbyError ? (
        <p className="notice" role="status">
          {nearbyError}
          <a href={catalogLink()}>مشاهده خدمات</a>
        </p>
      ) : (
        nearby && (
          <>
            {!covered && (
              <div className="coverage-empty">
                <Icon name="Info" size={18} />
                <p>
                  هنوز متخصصی با محدوده پوشش ثبت‌شده برای این نشانی وجود ندارد.
                  فعلاً می‌توانید خدمات {active.city} را بر اساس دسته‌بندی
                  ببینید؛ فاصله و موجودی متخصص نمایش داده نمی‌شود.
                </p>
              </div>
            )}
            <div
              className="nearby-categories"
              aria-label="دسته‌بندی خدمات محدوده"
            >
              <button
                className={selected === "all" ? "active" : ""}
                onClick={() => setSelected("all")}
                aria-pressed={selected === "all"}
              >
                <Icon name="LayoutGrid" size={19} /> همه خدمات{" "}
                <small>{fa(all.length)}</small>
              </button>
              {groups.map((g) => (
                <button
                  key={g.id}
                  className={selected === g.id ? "active" : ""}
                  onClick={() => setSelected(g.id)}
                  aria-pressed={selected === g.id}
                >
                  <Icon name={g.icon} size={19} />
                  {g.name}
                  <small>{fa(g.services.length)}</small>
                </button>
              ))}
            </div>
            <div className="nearby-service-grid">
              {visible.slice(0, 8).map((s) => (
                <div className="nearby-service-item" key={s.id}>
                  <ServiceCard
                    service={s}
                    favorites={favorites}
                    toggleFavorite={toggleFavorite}
                  />
                  {covered && s.providers?.length > 0 && (
                    <div className="provider-coverage">
                      <Icon name="UsersRound" size={16} />
                      <span>
                        {s.providers[0].name}
                        <small>
                          {fa(s.providers.length)} متخصص · از{" "}
                          {fa(s.providers[0].distanceKm)} کیلومتر فاصله مستقیم
                        </small>
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <a
              className="text-link nearby-all-link"
              href={catalogLink(selected, "", covered)}
            >
              مشاهده همه خدمات این دسته <Icon name="ArrowLeft" size={17} />
            </a>
          </>
        )
      )}
    </section>
  );
}

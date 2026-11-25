import React, { useEffect, useState } from "react";
import { Icon } from "./ui";
import { catalogLink } from "./lib";

const slides = [
  {
    title: "چه خدماتی نیاز دارید؟",
    action: "مشاهده همه خدمات",
    category: "all",
    image: "repair",
    alt: "بررسی و تعمیر تابلو برق توسط متخصص",
  },
  {
    title: "نظافت خانه را بسپارید",
    action: "خدمات نظافت",
    category: "cleaning",
    image: "cleaning",
    alt: "نظافت سطوح خانه با دستکش و دستمال",
  },
  {
    title: "رنگ تازه برای خانه",
    action: "خدمات نقاشی ساختمان",
    category: "painting",
    image: "painting",
    alt: "رنگ‌آمیزی دیوار با غلتک",
  },
  {
    title: "تعمیر لپ‌تاپ و کامپیوتر",
    action: "خدمات کامپیوتر",
    category: "computer-repair",
    image: "computer",
    alt: "قطعات داخلی لپ‌تاپ هنگام تعمیر",
  },
];

export default function HomeHero() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(Boolean(preference?.matches));
    const visibility = () => setHidden(document.hidden);
    change();
    visibility();
    preference?.addEventListener("change", change);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      preference?.removeEventListener("change", change);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  useEffect(() => {
    if (paused || hovered || focused || reduced || hidden) return;
    const timer = setInterval(
      () => setActive((value) => (value + 1) % slides.length),
      5000,
    );
    return () => clearInterval(timer);
  }, [paused, hovered, focused, reduced, hidden, active]);
  const slide = slides[active];
  return (
    <section
      className="home-hero home-hero-slider"
      aria-label="خدمات پیشنهادی"
      aria-roledescription="نمایش اسلاید"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
    >
      <div className="home-hero-copy">
        <h1 id="home-title">{slide.title}</h1>
        <a
          className="button home-hero-action"
          href={catalogLink(slide.category)}
        >
          {slide.action} <Icon name="ArrowLeft" size={19} />
        </a>
        <div className="hero-controls">
          <div className="hero-dots" aria-label="انتخاب اسلاید">
            {slides.map((item, index) => (
              <button
                key={item.image}
                type="button"
                aria-label={`اسلاید ${index + 1}: ${item.title}`}
                aria-pressed={active === index}
                onClick={() => setActive(index)}
              >
                <span />
              </button>
            ))}
          </div>
          {!reduced && (
            <button
              className="hero-pause"
              type="button"
              aria-label={paused ? "ادامه نمایش خودکار" : "توقف نمایش خودکار"}
              onClick={() => setPaused(!paused)}
            >
              <Icon name={paused ? "Play" : "Pause"} size={16} />
            </button>
          )}
        </div>
      </div>
      <div className="hero-image">
        {slides.map((item, index) => (
          <img
            key={item.image}
            src={`/images/banners/${item.image}.jpg`}
            alt={item.alt}
            hidden={index !== active}
            fetchPriority={index === 0 ? "high" : "low"}
            loading={index === 0 ? "eager" : "lazy"}
            width="1200"
            height="900"
          />
        ))}
      </div>
    </section>
  );
}

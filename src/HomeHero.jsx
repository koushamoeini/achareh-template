import React, { useEffect, useState } from "react";
import { Icon } from "./ui";
import { catalogLink } from "./lib";
import HomeIllustration from "./HomeIllustration";

const slides = [
  {
    title: "چه خدماتی نیاز دارید؟",
    action: "مشاهده همه خدمات",
    category: "all",
    image: "repair",
    alt: "تصویر متخصص و مشتری در خانه",
  },
  {
    title: "نظافت خانه را بسپارید",
    action: "خدمات نظافت",
    category: "cleaning",
    image: "cleaning",
    alt: "تصویر نظافت منزل",
  },
  {
    title: "رنگ تازه برای خانه",
    action: "خدمات نقاشی ساختمان",
    category: "painting",
    image: "painting",
    alt: "تصویر رنگ‌آمیزی دیوار با غلتک",
  },
  {
    title: "تعمیر لپ‌تاپ و کامپیوتر",
    action: "خدمات کامپیوتر",
    category: "computer-repair",
    image: "computer",
    alt: "تصویر تعمیر لپ‌تاپ",
  },
];

export default function HomeHero() {
  const [active, setActive] = useState(0);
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
    if (hovered || focused || reduced || hidden) return;
    const timer = setInterval(
      () => setActive((value) => (value + 1) % slides.length),
      5000,
    );
    return () => clearInterval(timer);
  }, [hovered, focused, reduced, hidden, active]);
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
        </div>
      </div>
      <div className="hero-image">
        {slides.map((item, index) =>
          index === 0 ? (
            <img
              key={item.image}
              src="/images/illustrations/home-v2.webp"
              srcSet="/images/illustrations/home-v2-768.webp 768w, /images/illustrations/home-v2-1200.webp 1200w, /images/illustrations/home-v2.webp 1752w"
              sizes="(max-width: 760px) 100vw, 50vw"
              alt={item.alt}
              hidden={index !== active}
              fetchPriority={index === 0 ? "high" : "low"}
              loading={index === 0 ? "eager" : "lazy"}
              width="1752"
              height="897"
            />
          ) : (
            <div
              key={item.image}
              className="hero-illustration"
              hidden={index !== active}
              role="img"
              aria-label={item.alt}
            >
              <HomeIllustration
                name={index === 1 ? "b4" : index === 2 ? "b6" : "b7"}
              />
            </div>
          ),
        )}
      </div>
    </section>
  );
}

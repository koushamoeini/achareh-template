import React, { useEffect, useState } from "react";
import { Icon } from "../shared/ui";
import { catalogLink } from "../shared/lib";
import { homePhotoPath } from "./home-service-photos";

const slides = [
  {
    title: "چه خدماتی نیاز دارید؟",
    action: "مشاهده همه خدمات",
    category: "all",
    image: "repair",
    src: homePhotoPath("hero-repair"),
    alt: "متخصص خدمات منزل با جعبه ابزار",
  },
  {
    title: "نظافت خانه را بسپارید",
    action: "خدمات نظافت",
    category: "cleaning",
    image: "cleaning",
    src: homePhotoPath("hero-cleaning"),
    alt: "تصویر نظافت منزل",
  },
  {
    title: "رنگ تازه برای خانه",
    action: "خدمات نقاشی ساختمان",
    category: "painting",
    image: "painting",
    src: homePhotoPath("hero-painting"),
    alt: "تصویر رنگ‌آمیزی دیوار با غلتک",
  },
  {
    title: "تعمیر لپ‌تاپ و کامپیوتر",
    action: "خدمات کامپیوتر",
    category: "computer-repair",
    image: "computer",
    src: homePhotoPath("hero-computer"),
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
        <div className="home-hero-kicker">
          <span key={slide.image} aria-hidden="true" />{" "}
          همه فن حریف، کنار شما
        </div>
        <h1 id="home-title" className="workspace-sr">
          همه فن حریف، درخواست خدمات منزل و تعمیرات ساختمان
        </h1>
        <h2 className="home-slide-title">{slide.title}</h2>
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
        <img
          src={slide.src}
          alt={slide.alt}
          fetchPriority={active === 0 ? "high" : "auto"}
          decoding="async"
          width={active === 0 ? 1200 : 900}
          height={active === 0 ? 675 : 900}
        />
      </div>
    </section>
  );
}

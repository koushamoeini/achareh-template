import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import HomeHero from "../catalog/HomeHero";
import Home from "../catalog/Home";
import { renderToStaticMarkup } from "react-dom/server";
import { categories, services } from "../../../server/catalog/catalog";
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("rotates through four service banners every five seconds and pauses on interaction", () => {
  const { container } = render(<HomeHero />);
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
    "چه خدماتی نیاز دارید؟",
  );
  expect(container.querySelector(".home-hero-copy p")).toBeNull();
  for (const title of [
    "نظافت خانه را بسپارید",
    "رنگ تازه برای خانه",
    "تعمیر لپ‌تاپ و کامپیوتر",
    "چه خدماتی نیاز دارید؟",
  ]) {
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(title);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "همه فن حریف، درخواست خدمات منزل و تعمیرات ساختمان",
    );
    expect(
      container.querySelectorAll(".hero-image > :not([hidden])"),
    ).toHaveLength(1);
  }
  expect(
    screen.queryByRole("button", { name: "توقف نمایش خودکار" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /اسلاید 3/ }));
  expect(
    screen
      .getByRole("link", { name: "خدمات نقاشی ساختمان" })
      .getAttribute("href"),
  ).toBe("/category/building/house-painting/");
});
it("respects reduced motion and still allows manual slide selection", () => {
  matchMedia.mockReturnValue({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  render(<HomeHero />);
  act(() => vi.advanceTimersByTime(15000));
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
    "چه خدماتی نیاز دارید؟",
  );
  fireEvent.click(screen.getByRole("button", { name: /اسلاید 2/ }));
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
    "نظافت خانه را بسپارید",
  );
});
it("does not reuse homepage images across banners, service cards, or guides", () => {
  const html = renderToStaticMarkup(
    <Home
      catalog={{ categories, services }}
      favorites={[]}
      toggleFavorite={() => {}}
    />,
  );
  const images = [
    ...html.matchAll(
      /<img\b[^>]*\bsrc="(\/images\/home-services-v2\/[^\"]+)"/g,
    ),
  ].map((match) => match[1]);
  expect(images.length).toBeGreaterThan(15);
  expect(new Set(images).size).toBe(images.length);
});

import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import HomeHero from "./HomeHero";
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
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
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
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
    expect(
      container.querySelectorAll(".hero-image img:not([hidden])"),
    ).toHaveLength(1);
  }
  fireEvent.click(screen.getByRole("button", { name: "توقف نمایش خودکار" }));
  act(() => vi.advanceTimersByTime(10000));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "چه خدماتی نیاز دارید؟",
  );
  fireEvent.click(screen.getByRole("button", { name: /اسلاید 3/ }));
  expect(
    screen
      .getByRole("link", { name: "خدمات نقاشی ساختمان" })
      .getAttribute("href"),
  ).toBe("/services/painting");
});
it("respects reduced motion and still allows manual slide selection", () => {
  matchMedia.mockReturnValue({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  render(<HomeHero />);
  act(() => vi.advanceTimersByTime(15000));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "چه خدماتی نیاز دارید؟",
  );
  fireEvent.click(screen.getByRole("button", { name: /اسلاید 2/ }));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "نظافت خانه را بسپارید",
  );
});

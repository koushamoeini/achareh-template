import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import HomeHero from "./HomeHero";
import Home from "./Home";
import { LocationContext } from "./Location";
import { categories, services } from "../server/catalog";

const catalog = { categories, services };
afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
});
it("lets customers search the catalog and view matching services", () => {
  render(<HomeHero catalog={catalog} />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "به چه خدماتی نیاز دارید؟",
  );
  const search = screen.getByRole("searchbox", { name: "جستجوی خدمت" });
  fireEvent.change(search, { target: { value: "لوله" } });
  expect(
    screen.getByRole("region", { name: "نتایج پیشنهادی" }).querySelectorAll("a")
      .length,
  ).toBeGreaterThan(1);
  fireEvent.submit(
    screen.getByRole("search", { name: "جستجوی خدمات صفحه اصلی" }),
  );
  expect(window.location.pathname).toBe("/services");
  expect(new URLSearchParams(window.location.search).get("q")).toBe("لوله");
});
it("opens the address picker from the selected city", () => {
  const openPicker = vi.fn();
  render(
    <LocationContext.Provider
      value={{ city: "شیراز", active: null, openPicker }}
    >
      <HomeHero catalog={catalog} />
    </LocationContext.Provider>,
  );
  expect(
    screen.getByRole("button", { name: "تغییر نشانی" }).textContent,
  ).toContain("شیراز");
  fireEvent.click(screen.getByRole("button", { name: "تغییر نشانی" }));
  expect(openPicker).toHaveBeenCalledOnce();
});
it("does not reuse homepage images across service cards or guides", () => {
  const html = renderToStaticMarkup(
    <Home catalog={catalog} favorites={[]} toggleFavorite={() => {}} />,
  );
  const images = [
    ...html.matchAll(
      /<img\b[^>]*\bsrc="(\/images\/home-services-v2\/[^\"]+)"/g,
    ),
  ].map((match) => match[1]);
  expect(images.length).toBeGreaterThan(10);
  expect(new Set(images).size).toBe(images.length);
});

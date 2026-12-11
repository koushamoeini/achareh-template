import React from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import Detail from "../catalog/Detail";
import Catalog from "../catalog/Catalog";
import ServiceCard from "../catalog/ServiceCard";
import { categories, services } from "../../../server/catalog";
const catalog = { categories, services };
afterEach(cleanup);
it("uses the new service-specific photo only for the homepage card", () => {
  const service = services.find((s) => s.id === "decor-ee3c2a7e15");
  const props = { service, favorites: [], toggleFavorite: () => {} };
  const { container, rerender } = render(<ServiceCard {...props} homePhotography />);
  expect(container.querySelector(".service-photo img").getAttribute("src"))
    .toBe("/images/home-services-v2/blue-orange-patina-object-v4.webp");
  rerender(<ServiceCard {...props} />);
  expect(container.querySelector(".illustration-a0")).toBeTruthy();
});
it("shows the customer's digital specialties when filtering without fictional prices", () => {
  const { container } = render(
    <Catalog
      catalog={catalog}
      params={new URLSearchParams("category=web-development")}
      city="تهران"
      favorites={[]}
      toggleFavorite={() => {}}
    />,
  );
  expect(container.querySelectorAll(".service-card")).toHaveLength(4);
  expect(screen.getByRole("link", { name: "طراحی سایت" })).toBeTruthy();
  expect(screen.getAllByText("ثبت درخواست")).toHaveLength(4);
  expect(container.textContent).not.toContain("۰ تومان");
});
it("new specialty detail does not offer payment or unavailable booking", () => {
  const service = services.find((s) => s.name === "طراحی سایت");
  const { container } = render(
    <Detail
      service={service}
      catalog={catalog}
      city="تهران"
      favorites={[]}
      toggleFavorite={() => {}}
    />,
  );
  expect(
    screen
      .getByRole("link", { name: /ثبت درخواست این خدمت/ })
      .getAttribute("href"),
  ).toBe("/account?tab=requests&service=" + service.id);
  expect(
    container.querySelector(`a[href="/booking/${service.id}"]`),
  ).toBeNull();
  expect(container.textContent).not.toContain("NaN");
  expect(container.textContent).not.toContain("پیش‌پرداخت رزرو");
});

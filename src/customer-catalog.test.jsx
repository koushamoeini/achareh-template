import React from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import Detail from "./Detail";
import Catalog from "./Catalog";
import { categories, services } from "../server/catalog";
const catalog = { categories, services };
afterEach(cleanup);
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
  expect(screen.getAllByText("تعرفه در حال تکمیل")).toHaveLength(4);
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
    screen.getByRole("button", { name: "ثبت سفارش پس از تعیین تعرفه" })
      .disabled,
  ).toBe(true);
  expect(
    container.querySelector(`a[href="/booking/${service.id}"]`),
  ).toBeNull();
  expect(container.textContent).not.toContain("NaN");
  expect(container.textContent).not.toContain("پیش‌پرداخت رزرو");
});

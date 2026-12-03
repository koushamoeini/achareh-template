import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { categories, services } from "../../../server/catalog";
import { cities, timeSlots } from "../../../server/pricing";
let root, container;
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState({}, "", "/");
});
it("hydrates service content and navigates real URLs with updated SEO metadata", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  window.history.replaceState({}, "", "/service/plumbing");
  const props = {
    initialCatalog: { categories, services, cities, timeSlots },
    initialRoute: "/service/plumbing",
    initialSiteUrl: "https://kmoeini.ir",
    initialIndexable: true,
  };
  container = document.createElement("div");
  container.innerHTML = renderToString(<App {...props} />);
  document.body.append(container);
  await act(async () => {
    root = hydrateRoot(container, <App {...props} />);
  });
  expect(container.textContent).toContain("تعمیر لوله‌کشی، رفع نشتی آب");
  expect(document.head.querySelector('link[rel="canonical"]').href).toBe(
    "https://kmoeini.ir/service/plumbing",
  );
  await userEvent
    .setup()
    .click(screen.getByRole("link", { name: "همه خدمات" }));
  await waitFor(() => expect(window.location.pathname).toBe("/services"));
  expect(document.title).toContain("فهرست خدمات منزل");
  expect(document.head.querySelector('link[rel="canonical"]').href).toBe(
    "https://kmoeini.ir/services",
  );
  expect(
    error.mock.calls.filter((call) =>
      String(call[0]).toLowerCase().includes("hydration"),
    ),
  ).toHaveLength(0);
});

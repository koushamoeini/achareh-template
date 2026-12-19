import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { launchCatalog } from "../../../shared/service-routes";
import { categories, services } from "../../../server/catalog/catalog";
import { cities, timeSlots } from "../../../server/catalog/pricing";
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
  window.history.replaceState({}, "", "/services/faucet-installation-repair/");
  const props = {
    initialCatalog: launchCatalog({ categories, services, cities, timeSlots }),
    initialRoute: "/services/faucet-installation-repair/",
    initialSiteUrl: "https://kmoeini.ir",
    initialIndexable: true,
  };
  container = document.createElement("div");
  container.innerHTML = renderToString(<App {...props} />);
  document.body.append(container);
  await act(async () => {
    root = hydrateRoot(container, <App {...props} />);
  });
  expect(container.textContent).toContain("نصب و تعمیر شیر آلات");
  expect(document.head.querySelector('link[rel="canonical"]').href).toBe(
    "https://kmoeini.ir/services/faucet-installation-repair/",
  );
  await userEvent
    .setup()
    .click(screen.getByRole("link", { name: "همه خدمات" }));
  await waitFor(() => expect(window.location.pathname).toBe("/category/"));
  expect(document.title).toContain("دسته‌بندی خدمات");
  expect(document.head.querySelector('link[rel="canonical"]').href).toBe(
    "https://kmoeini.ir/category/",
  );
  expect(
    error.mock.calls.filter((call) =>
      String(call[0]).toLowerCase().includes("hydration"),
    ),
  ).toHaveLength(0);
});

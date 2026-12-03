import React from "react";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ThemeToggle from "../layout/ThemeToggle";
let media, change;
beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  media = {
    matches: false,
    addEventListener: vi.fn((event, listener) => {
      change = listener;
    }),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => media),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
it("follows device preference until the user chooses and persists the choice across remounts", async () => {
  media.matches = true;
  const view = render(<ThemeToggle />);
  expect(document.documentElement.dataset.theme).toBe("dark");
  act(() => {
    media.matches = false;
    change();
  });
  expect(document.documentElement.dataset.theme).toBe("light");
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "فعال‌کردن حالت تاریک" }));
  expect(localStorage.getItem("khaneyar-theme")).toBe("dark");
  view.unmount();
  render(<ThemeToggle />);
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(
    screen
      .getByRole("button", { name: "فعال‌کردن حالت روشن" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  act(() => change());
  expect(document.documentElement.dataset.theme).toBe("dark");
});
it("keeps manual switching usable with blocked storage and cleans up system listeners", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw Error("blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("blocked");
  });
  const view = render(<ThemeToggle />);
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "فعال‌کردن حالت تاریک" }));
  act(() => change());
  expect(document.documentElement.dataset.theme).toBe("dark");
  view.unmount();
  expect(media.removeEventListener).toHaveBeenCalledWith("change", change);
});
it("synchronizes an explicit preference changed in another tab", () => {
  localStorage.setItem("khaneyar-theme", "dark");
  render(<ThemeToggle />);
  localStorage.setItem("khaneyar-theme", "light");
  act(() =>
    window.dispatchEvent(
      new StorageEvent("storage", { key: "khaneyar-theme" }),
    ),
  );
  expect(document.documentElement.dataset.theme).toBe("light");
});
it("bootstrap applies stored theme before React and handles unavailable storage", () => {
  const script = readFileSync("frontend/public/assets/theme-init-v3.js", "utf8");
  for (const saved of ["dark", "light", null]) {
    const root = { dataset: {} },
      meta = { content: "" };
    runInNewContext(script, {
      localStorage: { getItem: () => saved },
      window: { matchMedia: () => ({ matches: true }) },
      document: { documentElement: root, querySelector: () => meta },
    });
    expect(root.dataset.theme).toBe(saved === "light" ? "light" : "dark");
    expect(meta.content).toBe(saved === "light" ? "#faf8f4" : "#101e19");
  }
  const root = { dataset: {} };
  runInNewContext(script, {
    localStorage: {
      getItem: () => {
        throw Error("blocked");
      },
    },
    window: {},
    document: { documentElement: root, querySelector: () => null },
  });
  expect(root.dataset.theme).toBe("light");
});

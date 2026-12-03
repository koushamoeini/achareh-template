import React from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ColorPreview from "../layout/ColorPreview";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it("keeps the color tester accessible and usable when its label is compact", () => {
  render(<ColorPreview />);
  const toggle = screen.getByRole("button", { name: "آزمایش رنگ سایت" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(
    screen.getByRole("button", { name: "بازگشت به رنگ اولیه" }),
  ).toBeTruthy();
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
});

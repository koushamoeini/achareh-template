import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import BlogDiscussion from "../catalog/BlogDiscussion";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("replaces the rating controls with a receipt and keeps comments available", async () => {
  const rated = { average: 4, count: 1, mine: 4 };
  const request = vi.fn(async (_url, options) => ({
    ok: true,
    json: async () => options.method === "PUT"
      ? { ratings: rated }
      : { ratings: { average: null, count: 0, mine: null }, canRate: true, comments: [], commentCount: 0 },
  }));
  vi.stubGlobal("fetch", request);
  render(<BlogDiscussion slug="article" />);

  const reader = userEvent.setup();
  await reader.click(await screen.findByRole("radio", { name: "۴ از ۵" }));
  await reader.click(screen.getByRole("button", { name: "ثبت امتیاز" }));

  expect(await screen.findByText("امتیاز شما ۴ از ۵ است")).toBeTruthy();
  expect(screen.queryAllByRole("radio")).toHaveLength(0);
  expect(screen.getByRole("textbox", { name: "متن نظر" })).toBeTruthy();
  expect(request.mock.calls.filter(([, options]) => options.method === "PUT")).toHaveLength(1);
});

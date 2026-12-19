import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocationContext } from "../location/Location";
import WorkWorkspace from "../work/WorkWorkspace";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("opens request details without charging and starts a conversation only after confirmation", async () => {
  const user = userEvent.setup();
  const request = {
    id: "work",
    title: "تعمیر یخچال",
    serviceName: "تعمیر یخچال",
    city: "تهران",
    district: "منطقه ۱",
    description: "یخچال خنک نمی‌کند",
    status: "open",
    images: [],
  };
  let started = false;
  const fetchMock = vi.fn((url, options) => {
    if (url === "/api/workspace/requests/work/conversation") {
      started = true;
      return Promise.resolve({
        ok: true,
        json: async () => ({ id: "thread" }),
      });
    }
    if (url === "/api/workspace/conversations/thread")
      return Promise.resolve({
        ok: true,
        json: async () => ({ messages: [], writable: true }),
      });
    return Promise.resolve({
      ok: true,
      json: async () => ({
        requests: [request],
        threads: started
          ? [
              {
                id: "thread",
                work: "work",
                title: request.title,
                partner: "مشتری",
                status: "open",
              },
            ]
          : [],
      }),
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  const page = (requestId, view, threadId) => (
    <LocationContext.Provider value={{ addresses: [], loading: false }}>
      <WorkWorkspace
        requestId={requestId}
        view={view}
        threadId={threadId}
        user={{ role: "professional", id: "pro" }}
        catalog={{ cities: ["تهران"] }}
      />
    </LocationContext.Provider>
  );
  const { rerender } = render(page());
  const link = await screen.findByRole("link", { name: /مشاهده جزئیات/ });
  const url = new URL(link.href);
  expect(url.pathname).toBe("/professional");
  expect(url.searchParams.get("tab")).toBe("requests");
  expect(screen.queryByText("یخچال خنک نمی‌کند")).toBeNull();
  expect(
    screen.queryByRole("navigation", { name: "فهرست گفتگوها" }),
  ).toBeNull();
  rerender(page(url.searchParams.get("request")));
  expect(screen.getByText("یخچال خنک نمی‌کند")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "ارسال پیام" }));
  expect(
    fetchMock.mock.calls.filter(([url]) =>
      url.includes("/requests/work/conversation"),
    ),
  ).toHaveLength(0);
  await user.click(screen.getByRole("button", { name: "انصراف" }));
  expect(
    fetchMock.mock.calls.filter(([url]) =>
      url.includes("/requests/work/conversation"),
    ),
  ).toHaveLength(0);
  await user.click(screen.getByRole("button", { name: "ارسال پیام" }));
  await user.click(screen.getByRole("button", { name: "تأیید و شروع گفتگو" }));
  expect(window.location.pathname + window.location.search).toBe("/pro/conversations/?thread=thread");
  rerender(page(null, "conversations", "thread"));
  expect(
    await screen.findByRole("region", { name: "گفتگوی خصوصی" }),
  ).toBeTruthy();
  expect(screen.queryByText("یخچال خنک نمی‌کند")).toBeNull();
  expect(await screen.findByRole("textbox", { name: "پیام" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "بازگشت از گفتگو" }));
  expect(window.location.pathname + window.location.search).toBe("/pro/conversations/");
  rerender(page(null, "conversations"));
  const chat = await screen.findByRole("link", { name: /مشتری.*تعمیر یخچال/ });
  expect(new URL(chat.href).searchParams.get("thread")).toBe("thread");
  rerender(page("work"));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "ادامه گفتگو" })).toBeTruthy(),
  );
  expect(
    fetchMock.mock.calls.filter(([url]) =>
      url.includes("/requests/work/conversation"),
    ),
  ).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "ادامه گفتگو" }));
  expect(window.location.pathname + window.location.search).toBe("/pro/conversations/?thread=thread");
  rerender(page(null, "conversations", "thread"));
  expect(
    await screen.findByRole("region", { name: "گفتگوی خصوصی" }),
  ).toBeTruthy();
  expect(
    fetchMock.mock.calls.filter(([url]) =>
      url.includes("/requests/work/conversation"),
    ),
  ).toHaveLength(1);
});

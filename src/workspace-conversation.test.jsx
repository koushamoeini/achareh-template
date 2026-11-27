import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocationContext } from "./Location";
import WorkWorkspace from "./WorkWorkspace";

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
  render(
    <LocationContext.Provider value={{ addresses: [], loading: false }}>
      <WorkWorkspace
        user={{ role: "professional", id: "pro" }}
        catalog={{ cities: ["تهران"] }}
      />
    </LocationContext.Provider>,
  );
  await user.click(await screen.findByText("مشاهده جزئیات"));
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
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "ادامه گفتگو" })).toBeTruthy(),
  );
  expect(
    fetchMock.mock.calls.filter(([url]) =>
      url.includes("/requests/work/conversation"),
    ),
  ).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "ادامه گفتگو" }));
  expect(
    fetchMock.mock.calls.filter(([url]) =>
      url.includes("/requests/work/conversation"),
    ),
  ).toHaveLength(1);
});

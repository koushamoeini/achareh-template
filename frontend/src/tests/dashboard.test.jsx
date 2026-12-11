import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CustomerPanel from "../account/CustomerPanel";
import ProfessionalPanel from "../account/ProfessionalPanel";
import SpecialistWallet from "../work/SpecialistWallet";

beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const json = (data) => Promise.resolve({ ok: true, json: async () => data });
const summary = {
  open: 2,
  current: 1,
  completed: 3,
  conversations: 4,
  recent: [],
  documentsReady: true,
  balance: 50000,
  specialties: 1,
};
it("opens customer overview by default with real summary links and a mobile menu", async () => {
  const interaction = userEvent.setup();
  fetch.mockImplementation(() => json(summary));
  render(
    <CustomerPanel
      user={{ id: "a", name: "مشتری نمونه", role: "customer" }}
      params={new URLSearchParams()}
      next="/account"
      logout={vi.fn()}
    />,
  );
  expect(await screen.findByText("درخواست‌های باز")).toBeTruthy();
  expect(
    screen.getByRole("heading", { name: "سلام، مشتری نمونه" }),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "ثبت اولین درخواست" })
      .getAttribute("href"),
  ).toBe("/account?tab=requests");
  const button = screen.getByRole("button", { name: "باز کردن منوی حساب" });
  expect(button.getAttribute("aria-expanded")).toBe("false");
  await interaction.click(button);
  expect(button.getAttribute("aria-expanded")).toBe("true");
});
it("keeps the incomplete specialist overview accessible and links to document uploads", async () => {
  fetch.mockImplementation((url) =>
    json(
      url.endsWith("/profile")
        ? { profile: null, verification: "incomplete" }
        : { ...summary, documentsReady: false },
    ),
  );
  render(
    <ProfessionalPanel
      catalog={{ cities: ["تهران"], services: [] }}
      user={{ id: "a", name: "متخصص نمونه", role: "professional" }}
      logout={vi.fn()}
    />,
  );
  expect(
    await screen.findByRole("link", { name: "بارگذاری مدارک" }),
  ).toBeTruthy();
  expect(
    screen.getByText("کیف پول").closest("a").getAttribute("aria-disabled"),
  ).toBe("true");
  expect(screen.queryByText("منتظر تأیید مدیر")).toBeNull();
});
it("shows wallet balance, sandbox context and verified transaction history", async () => {
  fetch.mockImplementation(() =>
    json({
      sandbox: true,
      balance: 50000,
      transactions: [
        {
          id: "payment",
          amount: 50000,
          status: "paid",
          reference: "123456",
          createdAt: Date.now(),
        },
      ],
    }),
  );
  render(<SpecialistWallet />);
  expect(await screen.findByText("پرداخت موفق")).toBeTruthy();
  expect(screen.getByText("123456").parentElement.textContent).toBe(
    "شماره پیگیری: 123456",
  );
  expect(screen.getByText(/این کیف پول آزمایشی است/)).toBeTruthy();
  expect(screen.getByLabelText("مبلغ به تومان")).toBeTruthy();
});

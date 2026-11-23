import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthContext } from "./Auth";
import Account, { safeNext } from "./Account";
import Checkout from "./Checkout";
import { categories, services } from "../server/catalog";
import { cities, timeSlots } from "../server/pricing";
const json = (data, status = 200) =>
  Promise.resolve({ ok: status < 400, json: async () => data });
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  window.history.replaceState({}, "", "/account");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const guest = {
  user: null,
  loading: false,
  error: "",
  refresh: async () => {},
  setUser: vi.fn(),
  logout: async () => {},
};
it("shows the sandbox inbox then submits the OTP without storing or resending the national ID", async () => {
  const interaction = userEvent.setup(),
    setUser = vi.fn();
  fetch.mockImplementation((url) =>
    url.endsWith("/sms/sandbox")
      ? json({ challengeId: "test-challenge", sandboxCode: "417621" })
      : json({ user: { id: "demo", role: "customer" } }),
  );
  render(
    <AuthContext.Provider value={{ ...guest, smsSandbox: true, setUser }}>
      <Account />
    </AuthContext.Provider>,
  );
  await interaction.type(screen.getByLabelText("شماره موبایل"), "09123456770");
  await interaction.type(screen.getByLabelText("کد ملی آزمایشی"), "۰۰۰۰۰۰۰۰۱۹");
  await interaction.type(screen.getByLabelText("رمز عبور"), "test-password");
  await interaction.click(
    screen.getByRole("button", { name: "دریافت کد آزمایشی" }),
  );
  await screen.findByText("417621");
  expect(setUser).not.toHaveBeenCalled();
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    phone: "09123456770",
    nationalId: "0000000019",
    role: "customer",
    purpose: "login",
  });
  await interaction.type(screen.getByLabelText("کد پیامک"), "417621");
  await interaction.click(screen.getByRole("button", { name: "ورود و ادامه" }));
  await waitFor(() => expect(setUser).toHaveBeenCalled());
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
    phone: "09123456770",
    role: "customer",
    password: "test-password",
    challengeId: "test-challenge",
    smsCode: "417621",
  });
});
it("lets a specialist filter the catalog and save a private work profile", async () => {
  const interaction = userEvent.setup();
  const professional = {
    id: "expert",
    name: "متخصص نمونه",
    role: "professional",
  };
  let saved;
  fetch.mockImplementation((url, options) => {
    if (url !== "/api/professional/profile")
      throw Error(`Unexpected request: ${url}`);
    if (options?.method === "PUT") saved = JSON.parse(options.body);
    return json({ profile: saved || null });
  });
  render(
    <AuthContext.Provider value={{ ...guest, user: professional }}>
      <Account role="professional" catalog={{ categories, services, cities }} />
    </AuthContext.Provider>,
  );
  expect(
    await screen.findByRole("heading", { name: "پنل متخصص" }),
  ).toBeTruthy();
  await interaction.selectOptions(
    await screen.findByLabelText("دسته تخصص"),
    "web-development",
  );
  await interaction.type(screen.getByLabelText("جست‌وجوی تخصص"), "طراحی سایت");
  await interaction.click(screen.getByRole("checkbox", { name: "طراحی سایت" }));
  await interaction.click(
    screen.getByRole("checkbox", { name: "برای پذیرش کار آماده‌ام" }),
  );
  await interaction.click(
    screen.getByRole("button", { name: "ذخیره پروفایل" }),
  );
  expect(await screen.findByText("پروفایل کاری ذخیره شد.")).toBeTruthy();
  expect(saved).toEqual({
    city: "تهران",
    specialties: [services.find((service) => service.name === "طراحی سایت").id],
    accepting: true,
  });
});
it("direct checkout requires an account and preserves the chosen service in the login link", () => {
  render(
    <AuthContext.Provider value={guest}>
      <Checkout
        service={services.find((service) => service.id === "home-clean")}
        catalog={{ categories, services, cities, timeSlots }}
        city="تهران"
        setCity={() => {}}
      />
    </AuthContext.Provider>,
  );
  expect(
    screen.getByRole("heading", { name: "برای ثبت سفارش وارد حساب شوید" }),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: /ورود یا ساخت حساب/ })
      .getAttribute("href"),
  ).toBe("/account?next=%2Fbooking%2Fhome-clean");
  expect(screen.queryByLabelText("نام و نام خانوادگی")).toBeNull();
});
it("registration accepts Persian mobile digits and returns to the intended checkout", async () => {
  const user = userEvent.setup(),
    setUser = vi.fn();
  fetch.mockImplementation(() =>
    json(
      { user: { id: "customer", name: "کاربر جدید", phone: "09123456789" } },
      201,
    ),
  );
  render(
    <AuthContext.Provider value={{ ...guest, setUser }}>
      <Account params={new URLSearchParams("next=%2Fbooking%2Fplumbing")} />
    </AuthContext.Provider>,
  );
  await user.click(screen.getByRole("button", { name: "ساخت حساب" }));
  await user.type(screen.getByLabelText("نام و نام خانوادگی"), "کاربر جدید");
  await user.type(screen.getByLabelText("شماره موبایل"), "۰۹۱۲۳۴۵۶۷۸۹");
  await user.type(screen.getByLabelText("رمز عبور"), "long-test-password");
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: /ساخت حساب و ادامه/ }));
  await waitFor(() => expect(setUser).toHaveBeenCalled());
  expect(window.location.pathname).toBe("/booking/plumbing");
  const body = JSON.parse(fetch.mock.calls[0][1].body);
  expect(body.phone).toBe("09123456789");
  expect(body.password).toBe("long-test-password");
  expect(body.terms).toBeUndefined();
});
it("login errors are visible and external return URLs are refused", async () => {
  const user = userEvent.setup();
  fetch.mockImplementation(() =>
    json({ error: "شماره موبایل یا رمز عبور نادرست است." }, 401),
  );
  render(
    <AuthContext.Provider value={guest}>
      <Account />
    </AuthContext.Provider>,
  );
  await user.type(screen.getByLabelText("شماره موبایل"), "09123456789");
  await user.type(screen.getByLabelText("رمز عبور"), "wrong-password");
  await user.click(screen.getByRole("button", { name: "ورود و ادامه" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(window.location.pathname).toBe("/account");
  for (const url of [
    "https://attacker.example",
    "//attacker.example",
    "/api/payments/callback",
    "/\\attacker.example",
  ])
    expect(safeNext(url)).toBe("/account");
});

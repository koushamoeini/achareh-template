import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  render,
  screen,
  cleanup,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthContext } from "../account/Auth";
import Account, { safeNext } from "../account/Account";
import Checkout from "../orders/Checkout";
import { categories, services } from "../../../server/catalog";
import { cities, timeSlots } from "../../../server/pricing";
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
    return json({ profile: saved || null, verification: "approved" });
  });
  render(
    <AuthContext.Provider value={{ ...guest, user: professional }}>
      <Account
        role="professional"
        params={new URLSearchParams({ tab: "specialties" })}
        catalog={{ categories, services, cities }}
      />
    </AuthContext.Provider>,
  );
  expect(
    await screen.findByRole("heading", { name: "پروفایل کاری" }),
  ).toBeTruthy();
  const results = await screen.findByRole("group", { name: "تخصص‌های کاری" });
  expect(within(results).getAllByRole("checkbox")).toHaveLength(
    services.length,
  );
  expect(
    screen.queryByRole("button", { name: "نمایش تخصص‌های بیشتر" }),
  ).toBeNull();
  await interaction.selectOptions(
    screen.getByLabelText("دسته تخصص"),
    "web-development",
  );
  await interaction.type(screen.getByLabelText("جست‌وجوی تخصص"), "طراحی سایت");
  await interaction.click(screen.getByRole("checkbox", { name: "طراحی سایت" }));
  await interaction.click(screen.getByRole("button", { name: "انتخاب همه" }));
  expect(screen.getByRole("checkbox", { name: "منطقه 1" }).checked).toBe(true);
  await interaction.click(
    screen.getByRole("button", { name: "حذف انتخاب‌ها" }),
  );
  expect(screen.getByRole("checkbox", { name: "منطقه 1" }).checked).toBe(false);
  await interaction.click(screen.getByRole("checkbox", { name: "منطقه 1" }));
  expect(
    screen.queryByRole("checkbox", { name: "برای پذیرش کار آماده‌ام" }),
  ).toBeNull();
  await interaction.click(
    screen.getByRole("button", { name: "ذخیره پروفایل" }),
  );
  expect(await screen.findByText("پروفایل کاری ذخیره شد.")).toBeTruthy();
  expect(saved).toEqual({
    city: "تهران",
    specialties: [services.find((service) => service.name === "طراحی سایت").id],
    accepting: true,
    areas: ["منطقه 1"],
  });
});
it("keeps specialist document uploads and work history in separate dashboard views", async () => {
  const specialist = {
    id: "expert",
    name: "متخصص نمونه",
    role: "professional",
  };
  const catalog = { categories, services, cities };
  fetch.mockImplementation((url) => {
    if (url === "/api/professional/profile")
      return json({ profile: null, verification: "approved" });
    if (url === "/api/professional/details")
      return json({
        hasNationalId: true,
        uploadsAvailable: true,
        documents: ["national-card"],
        verification: "incomplete",
        rates: [],
      });
    if (url === "/api/professional/orders") return json([]);
    throw Error(`Unexpected request: ${url}`);
  });
  const page = (tab) => (
    <AuthContext.Provider value={{ ...guest, user: specialist }}>
      <Account
        role="professional"
        catalog={catalog}
        params={new URLSearchParams({ tab })}
      />
    </AuthContext.Provider>
  );
  const { rerender } = render(page("documents"));
  expect(
    screen
      .getByRole("link", { name: "مدارک هویتی" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(await screen.findByLabelText("عکس کارت ملی")).toBeTruthy();
  expect(screen.getByLabelText("عکس شناسنامه").disabled).toBe(false);
  expect(screen.queryByLabelText("نام خانوادگی")).toBeNull();
  rerender(page("history"));
  expect(
    await screen.findByText("هنوز سفارشی به شما ارجاع نشده است."),
  ).toBeTruthy();
  expect(screen.queryByLabelText("عکس شناسنامه")).toBeNull();
});
it("saves customer details and keeps the request section connected to the catalog", async () => {
  const interaction = userEvent.setup();
  const user = {
    id: "customer",
    name: "مشتری نمونه",
    phone: "09123456789",
    role: "customer",
  };
  const setUser = vi.fn();
  const catalog = { categories, services, cities };
  fetch.mockImplementation((url, options) => {
    if (url === "/api/auth/profile")
      return json({ user: { ...user, ...JSON.parse(options.body) } });
    if (url === "/api/workspace") return json({ requests: [], threads: [] });
    if (url === "/api/workspace?view=conversations")
      return json({ threads: [] });
    throw Error(`Unexpected request: ${url}`);
  });
  const page = (tab) => (
    <AuthContext.Provider value={{ ...guest, user, setUser }}>
      <Account catalog={catalog} params={new URLSearchParams({ tab })} />
    </AuthContext.Provider>
  );
  const { rerender } = render(page("details"));
  await interaction.clear(screen.getByLabelText("نام و نام خانوادگی"));
  await interaction.type(
    screen.getByLabelText("نام و نام خانوادگی"),
    "مشتری جدید",
  );
  await interaction.click(screen.getByRole("button", { name: "ذخیره مشخصات" }));
  await waitFor(() =>
    expect(setUser).toHaveBeenCalledWith({ ...user, name: "مشتری جدید" }),
  );
  rerender(page("requests"));
  expect(
    screen
      .getByRole("link", { name: "درخواست‌های من" })
      .getAttribute("aria-current"),
  ).toBe("page");
  expect(
    await screen.findByRole("heading", { name: "انتشار درخواست جدید" }),
  ).toBeTruthy();
  rerender(page("conversations"));
  expect(
    await screen.findByRole("heading", { name: "هنوز گفتگویی شروع نشده است" }),
  ).toBeTruthy();
  expect(
    screen.queryByRole("heading", { name: "انتشار درخواست جدید" }),
  ).toBeNull();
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
  fetch.mockImplementation((url) =>
    url.endsWith("/sms/sandbox")
      ? json({ challengeId: "signup", sandboxCode: "417621" })
      : json(
          {
            user: { id: "customer", name: "کاربر جدید", phone: "09123456789" },
          },
          201,
        ),
  );
  render(
    <AuthContext.Provider
      value={{ ...guest, setUser, customerSignupSandbox: true }}
    >
      <Account params={new URLSearchParams("next=%2Fbooking%2Fplumbing")} />
    </AuthContext.Provider>,
  );
  await user.click(screen.getByRole("button", { name: "ساخت حساب" }));
  await user.type(screen.getByLabelText("نام", { exact: true }), "کاربر");
  await user.type(screen.getByLabelText("نام خانوادگی"), "جدید");
  expect(screen.queryByLabelText("کد ملی")).toBeNull();
  await user.type(screen.getByLabelText("شماره موبایل"), "۰۹۱۲۳۴۵۶۷۸۹");
  await user.type(screen.getByLabelText("رمز عبور"), "long-test-password");
  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "دریافت کد آزمایشی" }));
  await screen.findByText("417621");
  expect(setUser).not.toHaveBeenCalled();
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    phone: "09123456789",
    role: "customer",
    purpose: "register",
  });
  await user.type(screen.getByLabelText("کد پیامک"), "۴۱۷۶۲۱");
  await user.click(screen.getByRole("button", { name: /ساخت حساب و ادامه/ }));
  await waitFor(() => expect(setUser).toHaveBeenCalled());
  expect(window.location.pathname).toBe("/booking/plumbing");
  const body = JSON.parse(fetch.mock.calls[1][1].body);
  expect(body.phone).toBe("09123456789");
  expect(body.password).toBe("long-test-password");
  expect(body.terms).toBeUndefined();
  expect(body.nationalId).toBeUndefined();
});
it("specialists sign in with mobile and password before document verification", async () => {
  const interaction = userEvent.setup();
  const setUser = vi.fn();
  fetch.mockImplementation(() =>
    json({ user: { id: "pro", role: "professional" } }),
  );
  render(
    <AuthContext.Provider
      value={{ ...guest, setUser, specialistSignupSandbox: true }}
    >
      <Account role="professional" />
    </AuthContext.Provider>,
  );
  expect(screen.queryByLabelText("کد ملی")).toBeNull();
  await interaction.type(screen.getByLabelText("شماره موبایل"), "09123456770");
  await interaction.click(screen.getByRole("button", { name: "ورود و ادامه" }));
  expect(fetch).not.toHaveBeenCalled();
  await interaction.type(
    screen.getByLabelText("رمز عبور"),
    "specialist-password",
  );
  await interaction.click(screen.getByRole("button", { name: "ورود و ادامه" }));
  await waitFor(() => expect(setUser).toHaveBeenCalled());
  expect(fetch.mock.calls[0][0]).toBe("/api/auth/login");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    phone: "09123456770",
    password: "specialist-password",
    role: "professional",
  });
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

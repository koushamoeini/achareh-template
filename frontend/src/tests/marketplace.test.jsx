import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
} from "@testing-library/react";
import { AuthContext } from "../account/Auth";
import { LocationContext } from "../location/Location";
vi.mock("../location/MapPicker", () => ({
  default: ({ onChange, value }) => (
    <div>
      <button
        type="button"
        onClick={() => onChange({ latitude: 35.7, longitude: 51.4 })}
      >
        تأیید موقعیت روی نقشه
      </button>
      {value && <span>موقعیت تأیید شد</span>}
    </div>
  ),
}));
const testAuth = {
  user: { id: "test-user", name: "", phone: "", role: "customer" },
  loading: false,
  logout: async () => {},
  refresh: async () => {},
  setUser: () => {},
};
const render = (ui, openPicker = () => {}) =>
  rtlRender(
    <AuthContext.Provider value={testAuth}>
      <LocationContext.Provider
        value={{
          active: {
            city: "تهران",
            latitude: 35.7,
            longitude: 51.4,
            street: "خیابان نمونه، کوچه آزمایشی",
            plaque: "۱۲",
            unit: "۳",
            postalCode: "",
          },
          openPicker,
        }}
      >
        {ui}
      </LocationContext.Provider>
    </AuthContext.Provider>,
  );
import userEvent from "@testing-library/user-event";
import Header from "../layout/Header";
import Home from "../catalog/Home";
import Catalog from "../catalog/Catalog";
import Checkout from "../orders/Checkout";
import Orders from "../orders/Orders";
import { categories, services } from "../../../server/catalog/catalog";
import { quote, cities, timeSlots } from "../../../server/catalog/pricing";
const catalog = { categories, services, cities, timeSlots };
function json(value, status = 200) {
  return Promise.resolve({ ok: status < 400, status, json: async () => value });
}
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn());
  window.location.hash = "/";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("marketplace navigation", () => {
  it("lets the homepage category rail scroll to the left and back to the right", async () => {
    fetch.mockImplementation(() => json({}));
    const { container } = render(
      <Home catalog={catalog} favorites={[]} toggleFavorite={() => {}} />,
    );
    const rail = container.querySelector("#home-category-rail");
    expect(rail.children).toHaveLength(categories.length - 1);
    Object.defineProperties(rail, {
      clientWidth: { value: 400 },
      scrollWidth: { value: 900 },
      scrollLeft: { value: 0, writable: true },
      scrollBy: { value: vi.fn() },
    });
    fireEvent.scroll(rail);
    const left = screen.getByRole("button", {
      name: "حرکت دسته‌بندی‌ها به چپ",
    });
    const right = screen.getByRole("button", {
      name: "حرکت دسته‌بندی‌ها به راست",
    });
    expect(right.disabled).toBe(true);
    const user = userEvent.setup();
    await user.click(left);
    expect(rail.scrollBy).toHaveBeenLastCalledWith(
      expect.objectContaining({ left: -260 }),
    );
    rail.scrollLeft = -500;
    fireEvent.scroll(rail);
    expect(left.disabled).toBe(true);
    await user.click(right);
    expect(rail.scrollBy).toHaveBeenLastCalledWith(
      expect.objectContaining({ left: 260 }),
    );
  });
  it("omits the address picker from the signed-in customer header", () => {
    render(<Header catalog={catalog} route="/services/plumbing" />);
    expect(screen.queryByRole("button", { name: /انتخاب نشانی|تغییر نشانی/ })).toBeNull();
    expect(screen.queryByText(/خیابان نمونه/)).toBeNull();
  });
  it("opens real category content, supports keyboard selection and Escape returns focus", async () => {
    const user = userEvent.setup();
    render(
      <Header catalog={catalog} city="تهران" setCity={() => {}} route="/" />,
    );
    const trigger = screen.getByRole("button", { name: /دسته‌بندی خدمات/ });
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const repair = screen.getByRole("tab", { name: "تعمیرات" });
    repair.focus();
    await waitFor(() =>
      expect(
        screen
          .getByRole("link", { name: /تعمیر لوازم خانگی/ })
          .getAttribute("href"),
      ).toBe("/category/repair/home-appliance-repair/"),
    );
    await user.keyboard("{Escape}");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });
  it("normalizes Arabic letters in search and links to the actual service", async () => {
    const user = userEvent.setup();
    render(
      <Header catalog={catalog} city="تهران" setCity={() => {}} route="/" />,
    );
    await user.type(
      screen.getByRole("textbox", { name: "جستجو در خدمات" }),
      "لوله‌كشي",
    );
    expect(
      screen
        .getByRole("link", { name: "لوله کشی ساختمان" })
        .getAttribute("href"),
    ).toBe(
      "/services/building-plumbing/",
    );
  });
  it("filters the selected category and stores sorting in the URL", async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <Catalog
        catalog={catalog}
        city="تهران"
        params={new URLSearchParams("category=cleaning")}
        favorites={[]}
        toggleFavorite={() => {}}
      />,
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "مرتب‌سازی خدمات" }),
      "name",
    );
    expect(window.location.search).toBe("?sort=name");
    rerender(
      <Catalog catalog={catalog} city="تهران"
        params={new URLSearchParams("category=cleaning&sort=name")} favorites={[]} />,
    );
    expect(container.querySelector(".service-name").textContent).toBe(
      services
        .filter((s) => s.category === "cleaning")
        .sort((a, b) => a.name.localeCompare(b.name, "fa"))[0].name,
    );
    expect(container.querySelectorAll(".service-card")).toHaveLength(20);
  });
});
describe("booking and payment", () => {
  it("offers verification of an existing payment without creating a new charge", async () => {
    localStorage.setItem(
      "khaneyar-orders",
      JSON.stringify([{ id: "verify-test", token: "secret" }]),
    );
    fetch.mockImplementation((url) =>
      url === "/api/orders"
        ? json([])
        : json({
            id: "verify-test",
            status: "awaiting_payment",
            serviceName: "نظافت منزل",
            date: "2099-01-01",
            slot: "09:00-12:00",
            city: "تهران",
            address: "نشانی نمونه",
            total: 390000,
            deposit: 50000,
            payment: {
              status: "pending",
              authority: "S00000000000000000000000000000000001",
            },
          }),
    );
    render(<Orders params={new URLSearchParams()} />);
    const verify = await screen.findByRole("link", {
      name: "بررسی دوباره پرداخت",
    });
    expect(verify.getAttribute("href")).toContain(
      "/api/payments/callback?Authority=S",
    );
    expect(verify.getAttribute("href")).toContain("&Status=OK");
    expect(fetch.mock.calls).toHaveLength(3);
    expect(
      JSON.parse(localStorage.getItem("khaneyar-orders"))[0].token,
    ).toBeUndefined();
  });
  it("keeps one booking after gateway failure, converts Persian mobile digits and retries payment safely", async () => {
    const user = userEvent.setup();
    let creates = 0,
      paymentAttempts = 0,
      createdBody;
    fetch.mockImplementation((url, options) => {
      const body = options?.body ? JSON.parse(options.body) : {};
      if (url === "/api/quote") return json(quote(body));
      if (url === "/api/addresses") return json([]);
      if (url === "/api/bookings") {
        creates++;
        createdBody = body;
        return json(
          { id: "order-test", token: "private-token", ...quote(body) },
          201,
        );
      }
      if (url.endsWith("/payments")) {
        paymentAttempts++;
        return json({ error: "درگاه موقتاً در دسترس نیست" }, 502);
      }
      throw Error(`Unexpected ${url}`);
    });
    render(
      <Checkout
        service={services.find((service) => service.id === "home-clean")}
        catalog={catalog}
        city="تهران"
        setCity={() => {}}
      />,
    );
    await user.click(screen.getAllByRole("radio", { name: /./ })[0]);
    await user.click(screen.getByRole("button", { name: /ادامه؛ نشانی/ }));
    await user.type(
      screen.getByLabelText("نام و نام خانوادگی"),
      "کاربر آزمایشی",
    );
    await user.type(screen.getByLabelText("شماره موبایل"), "۰۹۱۲۳۴۵۶۷۸۹");
    expect(screen.getByText(/خیابان نمونه، کوچه آزمایشی/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /ادامه؛ بازبینی/ }));
    await user.type(screen.getByLabelText(/کد تخفیف دارید/), "KHANE10");
    await user.click(screen.getByRole("button", { name: "اعمال کد" }));
    await screen.findByText(/کد KHANE10 اعمال شد/);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /پرداخت ۵۰/ }));
    await screen.findByRole("alert");
    expect(createdBody.phone).toBe("09123456789");
    expect(createdBody.coupon).toBe("KHANE10");
    expect(createdBody.latitude).toBe(35.7);
    expect(createdBody.plaque).toBe("۱۲");
    await user.click(screen.getByRole("button", { name: /پرداخت ۵۰/ }));
    await waitFor(() => expect(paymentAttempts).toBe(2));
    expect(creates).toBe(1);
    expect(
      JSON.parse(localStorage.getItem("khaneyar-orders"))[0].token,
    ).toBeUndefined();
  });
  it("does not claim successful payment from a forged result query parameter", async () => {
    localStorage.setItem(
      "khaneyar-orders",
      JSON.stringify([{ id: "test", token: "secret" }]),
    );
    fetch.mockImplementation((url) =>
      url === "/api/orders"
        ? json([])
        : json({
            id: "test",
            status: "awaiting_payment",
            serviceName: "نظافت منزل",
            date: "2099-01-01",
            slot: "09:00-12:00",
            city: "تهران",
            address: "نشانی نمونه",
            total: 390000,
            deposit: 50000,
          }),
    );
    render(
      <Orders result params={new URLSearchParams("order=test&state=paid")} />,
    );
    await screen.findByRole("heading", { name: "پرداخت تأیید نشده است" });
    expect(screen.queryByText("پرداخت آزمایشی تأیید شد")).toBeNull();
    expect(
      fetch.mock.calls.find((c) => c[0] === "/api/bookings/test")[1].headers
        .Authorization,
    ).toBe("Bearer secret");
  });
});

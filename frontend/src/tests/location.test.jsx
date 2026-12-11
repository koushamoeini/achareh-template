import React from "react";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthContext } from "../account/Auth";
import { LocationProvider, useLocation } from "../location/Location";
vi.mock("../location/MapPicker", () => ({
  default: ({ onChange, onConfirm }) => (
    <button
      onClick={() => {
        const p = { latitude: 35.7, longitude: 51.4 };
        onChange(p);
        onConfirm(p);
      }}
    >
      تأیید موقعیت و ادامه
    </button>
  ),
}));
const address = {
  id: "home",
  title: "منزل",
  city: "تهران",
  latitude: 35.7,
  longitude: 51.4,
  street: "خیابان نمونه، کوچه خانه",
  plaque: "12",
  unit: "3",
  postalCode: "",
};
const auth = { user: { id: "owner" }, loading: false };
function Probe() {
  const { active, openPicker, loading } = useLocation();
  return (
    <>
      <button disabled={loading} onClick={() => openPicker()}>
        انتخاب نشانی
      </button>
      <output>
        {active ? `${active.street} | ${active.plaque}` : "بدون نشانی"}
      </output>
    </>
  );
}
const response = (body, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });
beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function () {
      this.open = true;
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: function () {
      this.open = false;
    },
  });
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("header flow confirms map, edits suggested address and saves the account default", async () => {
  const user = userEvent.setup();
  let saved;
  fetch.mockImplementation((url, options) => {
    const body = options?.body ? JSON.parse(options.body) : {};
    if (url === "/api/addresses" && options?.method === "POST") {
      saved = { ...body, id: "new" };
      return response(saved, 201);
    }
    if (url === "/api/addresses") return response([]);
    if (url === "/api/location/active")
      return response({ address: body.addressId ? saved : null });
    if (url === "/api/location/reverse")
      return response({ street: address.street });
    if (url === "/api/location/nearby")
      return response({ scope: "city_catalog", groups: [] });
    throw Error(url);
  });
  render(
    <AuthContext.Provider value={auth}>
      <LocationProvider>
        <Probe />
      </LocationProvider>
    </AuthContext.Provider>,
  );
  await waitFor(() =>
    expect(screen.getByText("انتخاب نشانی").disabled).toBe(false),
  );
  await user.click(screen.getByText("انتخاب نشانی"));
  await user.click(screen.getByText("تأیید موقعیت و ادامه"));
  expect((await screen.findByLabelText("شرح نشانی")).value).toBe(
    address.street,
  );
  await user.clear(screen.getByLabelText("عنوان نشانی"));
  await user.type(screen.getByLabelText("عنوان نشانی"), "ولیعصر");
  await user.type(screen.getByLabelText("شرح نشانی"), "، کوچه دوم");
  await user.selectOptions(
    screen.getByLabelText("منطقه شهرداری تهران"),
    "منطقه 1",
  );
  await user.type(screen.getByLabelText("پلاک"), "۱۲");
  await user.type(screen.getByLabelText("واحد (اختیاری)"), "۳");
  await user.click(screen.getByRole("button", { name: /ثبت و انتخاب نشانی/ }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(saved.latitude).toBe(35.7);
  expect(saved.title).toBe("ولیعصر");
  expect(saved.street).toContain("کوچه دوم");
  expect(saved.plaque).toBe("12");
  expect(
    fetch.mock.calls.some(
      ([u, o]) =>
        u === "/api/location/active" &&
        JSON.parse(o.body || "{}").addressId === "new",
    ),
  ).toBe(true);
  expect(document.body.style.overflow).not.toBe("hidden");
});
it("redirects guests to signup before saving an address", async () => {
  const user = userEvent.setup();
  fetch.mockImplementation((url) =>
    url === "/api/location/reverse"
      ? response({ error: "unavailable" }, 502)
      : response({ scope: "city_catalog", groups: [] }),
  );
  render(
    <AuthContext.Provider value={{ user: null, loading: false }}>
      <LocationProvider>
        <Probe />
      </LocationProvider>
    </AuthContext.Provider>,
  );
  await user.click(screen.getByText("انتخاب نشانی"));
  await user.click(screen.getByText("تأیید موقعیت و ادامه"));
  await screen.findByText(/نشانی پیشنهادی دریافت نشد/);
  await user.type(screen.getByLabelText("شرح نشانی"), address.street);
  await user.selectOptions(
    screen.getByLabelText("منطقه شهرداری تهران"),
    "منطقه 1",
  );
  await user.type(screen.getByLabelText("پلاک"), "۱۲");
  await user.click(screen.getByRole("button", { name: /ثبت و انتخاب نشانی/ }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(sessionStorage.getItem("khaneyar-guest-address")).toBeNull();
  expect(new URLSearchParams(location.search).get("mode")).toBe("register");
  expect(fetch.mock.calls.some(([u]) => u === "/api/addresses")).toBe(false);
});
it("selects an existing account address without requesting the map again", async () => {
  const user = userEvent.setup();
  fetch.mockImplementation((url, options) => {
    if (url === "/api/addresses") return response([address]);
    if (url === "/api/location/active")
      return response({ address: options?.method === "POST" ? address : null });
    return response({ scope: "city_catalog", groups: [] });
  });
  render(
    <AuthContext.Provider value={auth}>
      <LocationProvider>
        <Probe />
      </LocationProvider>
    </AuthContext.Provider>,
  );
  await waitFor(() =>
    expect(screen.getByText("انتخاب نشانی").disabled).toBe(false),
  );
  await user.click(screen.getByText("انتخاب نشانی"));
  await user.click(screen.getByRole("button", { name: /منزل/ }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.getByText(/خیابان نمونه.*\| 12/)).toBeTruthy();
  expect(fetch.mock.calls.some(([u]) => u === "/api/location/reverse")).toBe(
    false,
  );
});
it("carries guest selection into an account without a default and clears account address on logout", async () => {
  const { id, ...guest } = address;
  sessionStorage.setItem("khaneyar-guest-address", JSON.stringify(guest));
  fetch.mockImplementation((url, options) => {
    if (url === "/api/addresses")
      return response(options?.method === "POST" ? address : []);
    if (url === "/api/location/active")
      return response({ address: options?.method === "POST" ? address : null });
    return response({ scope: "city_catalog", groups: [] });
  });
  const view = render(
    <AuthContext.Provider value={auth}>
      <LocationProvider>
        <Probe />
      </LocationProvider>
    </AuthContext.Provider>,
  );
  await waitFor(() =>
    expect(screen.getByText("انتخاب نشانی").disabled).toBe(false),
  );
  expect(screen.getByText(/خیابان نمونه.*\| 12/)).toBeTruthy();
  expect(sessionStorage.getItem("khaneyar-guest-address")).toBeNull();
  view.rerender(
    <AuthContext.Provider value={{ user: null, loading: false }}>
      <LocationProvider>
        <Probe />
      </LocationProvider>
    </AuthContext.Provider>,
  );
  await screen.findByText("بدون نشانی");
});

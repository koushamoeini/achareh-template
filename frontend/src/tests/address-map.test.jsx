import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthContext } from "../account/Auth";
import { LocationProvider, useLocation } from "../location/Location";
import MapPicker from "../location/MapPicker";
const engine = vi.hoisted(() => ({ current: null, events: {} }));
vi.mock("../location/map-engine", () => ({
  createMapEngine: vi.fn(async (container) => {
    engine.events = {};
    engine.current = {
      getCenter: () => ({ lat: 35.7, lng: 51.4 }),
      on: (event, callback) => {
        engine.events[event] = callback;
      },
      getContainer: () => container,
      // MapLibre resize emits movement events even when coordinates do not change.
      invalidateSize: () => {
        engine.events.movestart?.();
        engine.events.moveend?.();
      },
      remove: () => {},
    };
    return engine.current;
  }),
}));
function Probe() {
  const { openPicker, loading, active } = useLocation();
  return (
    <>
      <button disabled={loading} onClick={() => openPicker()}>
        انتخاب نشانی
      </button>
      <output>{active?.street || "بدون نشانی"}</output>
    </>
  );
}
const json = (value) => Promise.resolve({ ok: true, json: async () => value });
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
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("keeps a confirmed pin through resize and invalidates only a changed coordinate", async () => {
  const user = userEvent.setup(),
    onChange = vi.fn();
  render(<MapPicker city="تهران" value={null} onChange={onChange} />);
  const confirm = screen.getByRole("button", { name: "تأیید موقعیت روی نقشه" });
  await waitFor(() => expect(confirm.disabled).toBe(false));
  await user.click(confirm);
  onChange.mockClear();
  act(() => engine.current.invalidateSize());
  expect(onChange).not.toHaveBeenCalled();
  engine.current.getCenter = () => ({ lat: 35.701, lng: 51.401 });
  act(() => {
    engine.events.movestart();
    engine.events.moveend();
  });
  expect(onChange).toHaveBeenCalledWith(null);
});
it.each([false, true])(
  "saves confirmed coordinates after map resize during reverse lookup (account=%s)",
  async (account) => {
    const user = userEvent.setup();
    let finishReverse, saved;
    vi.stubGlobal(
      "fetch",
      vi.fn((url, options) => {
        const body = options?.body ? JSON.parse(options.body) : {};
        if (url === "/api/location/reverse")
          return new Promise((resolve) => {
            finishReverse = () =>
              resolve({
                ok: true,
                json: async () => ({ street: "خیابان نمونه، کوچه آزمایشی" }),
              });
          });
        if (url === "/api/addresses" && options?.method === "POST") {
          saved = { ...body, id: "new-address" };
          return json(saved);
        }
        if (url === "/api/addresses") return json([]);
        if (url === "/api/location/active")
          return json({ address: body.addressId ? saved : null });
        if (url === "/api/location/nearby")
          return json({ scope: "city_catalog", groups: [] });
        throw Error(url);
      }),
    );
    render(
      <AuthContext.Provider
        value={{ user: account ? { id: "owner" } : null, loading: false }}
      >
        <LocationProvider>
          <Probe />
        </LocationProvider>
      </AuthContext.Provider>,
    );
    await waitFor(() =>
      expect(screen.getByText("انتخاب نشانی").disabled).toBe(false),
    );
    await user.click(screen.getByText("انتخاب نشانی"));
    const confirm = screen.getByRole("button", {
      name: "تأیید موقعیت و ادامه",
    });
    await waitFor(() => expect(confirm.disabled).toBe(false));
    await user.click(confirm);
    act(() => engine.current.invalidateSize());
    await act(async () => finishReverse());
    await user.selectOptions(
      await screen.findByLabelText("منطقه شهرداری تهران"),
      "منطقه 1",
    );
    await user.type(await screen.findByLabelText("پلاک"), "۱۲");
    await user.click(
      screen.getByRole("button", { name: /ثبت و انتخاب نشانی/ }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    if (!account) {
      expect(sessionStorage.getItem("khaneyar-guest-address")).toBeNull();
      expect(new URLSearchParams(location.search).get("mode")).toBe("register");
      return;
    }
    const result = saved;
    expect(result.latitude).toBe(35.7);
    expect(result.longitude).toBe(51.4);
    expect(result.plaque).toBe("12");
  },
);

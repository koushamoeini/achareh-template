import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  render,
  screen,
  cleanup,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MapPicker from "../location/MapPicker";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("loads Leaflet, exposes visible attribution, confirms coordinates and invalidates a moved pin", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const onChange = vi.fn(),
    user = userEvent.setup();
  const { container } = render(
    <MapPicker city="تهران" value={null} onChange={onChange} />,
  );
  const confirm = screen.getByRole("button", { name: "تأیید موقعیت روی نقشه" });
  await waitFor(() => expect(confirm.disabled).toBe(false));
  expect(screen.getByRole("link", { name: "OpenStreetMap" })).toBeTruthy();
  const tile = container.querySelector(".leaflet-tile");
  expect(tile.src).toContain("https://tile.openstreetmap.org/");
  expect(tile.referrerPolicy).toBe("strict-origin-when-cross-origin");
  await user.click(confirm);
  expect(onChange).toHaveBeenCalledWith({
    latitude: 35.6892,
    longitude: 51.389,
  });
  const map = screen.getByRole("region", { name: /نقشه انتخاب موقعیت/ });
  map.focus();
  fireEvent.keyDown(map, {
    key: "ArrowRight",
    code: "ArrowRight",
    keyCode: 39,
    which: 39,
  });
  await waitFor(() => expect(onChange).toHaveBeenCalledWith(null));
});

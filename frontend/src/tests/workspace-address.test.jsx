import React, { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocationContext } from "../location/Location";
import WorkWorkspace from "../work/WorkWorkspace";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("uses the selected named address when publishing a customer request", async () => {
  const interaction = userEvent.setup();
  const addresses = ["گاندی", "ونک", "ولیعصر"].map((title, i) => ({
    id: String(i),
    title,
    city: "تهران",
    district: "منطقه 1",
    street: "خیابان نمونه",
    plaque: String(i + 1),
    unit: "۲",
  }));
  let sent;
  const openPicker = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn((url, options) => {
      if (url === "/api/workspace/requests") {
        sent = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          json: async () => ({ id: "work" }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ requests: [], threads: [] }),
      });
    }),
  );
  function Page() {
    const [active, setActive] = useState(addresses[0]);
    return (
      <LocationContext.Provider
        value={{
          addresses,
          active,
          select: async (a) => setActive(a),
          openPicker,
          loading: false,
        }}
      >
        <WorkWorkspace
          user={{ id: "customer", role: "customer" }}
          catalog={{
            cities: ["تهران"],
            categories: [
              {
                id: "building",
                name: "ساختمان",
                subcategories: [{ id: "pipes", name: "لوله‌کشی", count: 1 }],
              },
            ],
            services: [
              {
                id: "plumbing",
                name: "لوله کشی",
                category: "building",
                subcategory: "pipes",
              },
            ],
          }}
        />
      </LocationContext.Provider>
    );
  }
  render(<Page />);
  await interaction.click(
    screen.getByRole("button", { name: "ویرایش نشانی روی نقشه" }),
  );
  expect(openPicker).toHaveBeenCalledWith({ edit: addresses[0] });
  expect(
    screen.queryByRole("button", { name: "افزودن نشانی روی نقشه" }),
  ).toBeNull();
  await interaction.selectOptions(
    screen.getByLabelText("نشانی انجام کار"),
    "2",
  );
  await waitFor(() =>
    expect(screen.getByLabelText("نشانی انجام کار").value).toBe("2"),
  );
  await interaction.type(
    screen.getByLabelText("عنوان کار"),
    "تعمیر لوله آشپزخانه",
  );
  await interaction.selectOptions(
    screen.getByLabelText("گروه خدمات"),
    "building",
  );
  await interaction.selectOptions(
    screen.getByLabelText("زیرگروه خدمات"),
    "pipes",
  );
  await interaction.selectOptions(screen.getByLabelText("خدمت"), "plumbing");
  await interaction.type(
    screen.getByLabelText("شرح کار"),
    "لوله آشپزخانه دچار نشتی شده است.",
  );
  await interaction.click(screen.getByRole("button", { name: "ثبت درخواست" }));
  await waitFor(() => expect(sent?.addressId).toBe("2"));
  expect(sent.city).toBeUndefined();
  expect(sent.district).toBe("منطقه 1");
});

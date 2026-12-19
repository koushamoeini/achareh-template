import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "./app.js";
import { testAddress } from "./test-support.js";
import {
  services as customerServices,
  categories as customerCategories,
  specialtySource,
  serviceName,
} from "./catalog/catalog.js";
import { quote } from "./catalog/pricing.js";

test("customer specialties retain all source groups and never price an unconfigured specialty", () => {
  assert.equal(specialtySource.categoryCount, 10);
  assert.equal(specialtySource.subcategoryCount, 78);
  assert.equal(specialtySource.specialtyCount, 646);
  assert.equal(new Set(customerServices.map((s) => s.id)).size, 646);
  assert.equal(customerCategories.length, 11);
  for (const category of customerCategories.filter((c) => c.id !== "all"))
    assert.ok(customerServices.some((s) => s.category === category.id));
  for (const service of customerServices) {
    const group = customerCategories.find((c) => c.id === service.category);
    assert.ok(
      group?.subcategories.some((sub) => sub.id === service.subcategory),
    );
    if (service.pricingPending) {
      assert.equal(service.price, null);
      assert.throws(() => quote({ service: service.id }), /تعرفه/);
    }
  }
  assert.ok(customerServices.some((s) => s.name === "طراحی سایت"));
  assert.ok(customerServices.some((s) => s.name === "تعمیرات موبایل و تبلت"));
  assert.equal(serviceName("pruning"), "هرس درختان");
  assert.equal(quote({ service: "home-clean" }).total, 390000);
});

test("catalog and booking validation, persistence, and private data boundary", async () => {
  const dir = mkdtempSync(join(tmpdir(), "khaneyar-"));
  const path = join(dir, "test.sqlite");
  const { app, db } = createApp(path, { identityKey: Buffer.alloc(32, 1) });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.on("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const catalog = await (await fetch(base + "/api/services")).json();
    assert.equal(catalog.services.length, 646);
    assert.equal(catalog.categories.length, 11);
    const booking = {
      ...testAddress,
      service: "home-clean",
      city: "تهران",
      name: "کاربر آزمایشی",
      phone: "09123456789",
      address: "نشانی فرضی برای آزمایش",
      date: "2099-01-01",
    };
    assert.equal(
      (
        await fetch(base + "/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(booking),
        })
      ).status,
      401,
    );
    const signed = await fetch(base + "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "کاربر آزمایشی",
        firstName: "کاربر",
        lastName: "آزمایشی",
        nationalId: "0000000019",
        phone: "09123456789",
        password: "test-account-password",
      }),
    });
    const cookie = signed.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const post = (body) =>
      fetch(base + "/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie },
        body: JSON.stringify(body),
      });
    for (const bad of [
      { ...booking, phone: "123" },
      { ...booking, service: "unknown" },
      { ...booking, date: "2000-01-01" },
      { ...booking, city: "unknown" },
      { ...booking, address: "x" },
      { ...booking, name: 123 },
    ]) {
      assert.equal((await post(bad)).status, 400);
    }
    const response = await post(booking);
    assert.equal(response.status, 201);
    const result = await response.json();
    assert.match(result.id, /^[a-f0-9-]{36}$/);
    assert.equal(
      (await fetch(base + `/api/bookings/${result.id}`)).status,
      404,
    );
    const authorized = await fetch(base + `/api/bookings/${result.id}`, {
      headers: { Cookie: cookie },
    });
    assert.equal(authorized.status, 200);
    assert.equal((await authorized.json()).token_hash, undefined);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM bookings").get().n, 1);
    assert.equal((await fetch(base + "/api/bookings")).status, 404);
    db.close();
    const reopened = createApp(path, { identityKey: Buffer.alloc(32, 1) });
    assert.equal(
      reopened.db
        .prepare("SELECT name FROM bookings WHERE id = ?")
        .get(result.id).name,
      booking.name,
    );
    reopened.db.close();
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true });
  }
});

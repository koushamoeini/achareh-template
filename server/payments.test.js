import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./app.js";
import { createZarinpal } from "./payments/zarinpal.js";
import { startTestApp, testAddress } from "./test-support.js";

test("Zarinpal HTTP 401/code -51 is definitive failure; server errors remain unverified", async () => {
  const unpaid = createZarinpal({
    fetchImpl: async () => ({
      ok: false,
      status: 401,
      json: async () => ({ data: {}, errors: { code: -51 } }),
    }),
  });
  assert.equal(
    (
      await unpaid.verify({
        authority: "S00000000000000000000000000000000001",
        amountToman: 50000,
      })
    ).paid,
    false,
  );
  const offline = createZarinpal({
    fetchImpl: async () => ({
      ok: false,
      status: 500,
      json: async () => ({ errors: { code: -52 } }),
    }),
  });
  await assert.rejects(() =>
    offline.verify({
      authority: "S00000000000000000000000000000000001",
      amountToman: 50000,
    }),
  );
});

async function setup(t, gateway, legacyBookingPayments = true) {
  const { client, db } = await startTestApp(t, { gateway, legacyBookingPayments });
  const account = client();
  await account.request("/api/auth/register", {
    name: "کاربر آزمایش",
    phone: "09123456789",
    password: "test-payment-password",
  });
  const request = (path, body, token) =>
    account.request(
      path,
      body,
      token ? { Authorization: `Bearer ${token}` } : {},
    );
  const book = async (extra = {}) =>
    (
      await request("/api/bookings", {
        ...testAddress,
        service: "home-clean",
        city: "تهران",
        name: "کاربر تست",
        phone: "09123456789",
        address: "نشانی آزمایشی خیابان نمونه",
        date: "2099-01-01",
        ...extra,
      })
    ).json();
  return { request, book, db };
}
const authority = "S00000000000000000000000000000000001";
test("customer booking payments are disabled in the marketplace", async (t) => {
  const { request, book, db } = await setup(t, undefined, false);
  const order = await book();
  assert.equal((await request(`/api/bookings/${order.id}/payments`, {})).status, 410);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM payments").get().count, 0);
});
test("simultaneous payment clicks create only one gateway request", async (t) => {
  let release,
    started,
    requests = 0;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const seen = new Promise((resolve) => {
    started = resolve;
  });
  const { request, book } = await setup(t, {
    request: async () => {
      requests++;
      started();
      await gate;
      return {
        authority,
        url: `https://sandbox.zarinpal.com/pg/StartPay/${authority}`,
      };
    },
  });
  const order = await book();
  const first = request(`/api/bookings/${order.id}/payments`, {}, order.token);
  await seen;
  try {
    assert.equal(
      (await request(`/api/bookings/${order.id}/payments`, {}, order.token))
        .status,
      409,
    );
  } finally {
    release();
  }
  assert.equal((await first).status, 200);
  assert.equal(requests, 1);
});
test("server owns price, discount and deposit; cancelled order cannot pay", async (t) => {
  const { request, book } = await setup(t, {});
  const order = await book({
    quantity: 2,
    coupon: "KHANE10",
    total: 1,
    deposit: 1,
  });
  assert.equal(order.total, 702000);
  assert.equal(order.deposit, 50000);
  assert.equal(order.discount, 78000);
  assert.equal(
    (await request(`/api/bookings/${order.id}`, undefined, "wrong")).status,
    200,
  );
  assert.equal(
    (await request(`/api/bookings/${order.id}/cancel`, {}, order.token)).status,
    200,
  );
  assert.equal(
    (await request(`/api/bookings/${order.id}/payments`, {}, order.token))
      .status,
    409,
  );
  assert.equal(
    (await request("/api/quote", { service: "home-clean", quantity: -1 }))
      .status,
    400,
  );
  assert.equal(
    (await request("/api/quote", { service: "home-clean", coupon: "INVALID" }))
      .status,
    400,
  );
  assert.equal(
    (await request("/api/bookings", { date: "2099-02-31" })).status,
    400,
  );
});
test("gateway verifies stored amount, callback replay is safe and paid orders cannot pay twice", async (t) => {
  let requests = 0,
    verifications = 0;
  const gateway = {
    request: async (p) => {
      requests++;
      assert.equal(p.amountToman, 50000);
      assert.equal(
        p.callbackUrl,
        "http://127.0.0.1:5173/api/payments/callback",
      );
      return {
        authority,
        url: `https://sandbox.zarinpal.com/pg/StartPay/${authority}`,
      };
    },
    verify: async (p) => {
      verifications++;
      assert.equal(p.amountToman, 50000);
      return { paid: true, refId: "12345" };
    },
  };
  const { request, book } = await setup(t, gateway),
    order = await book();
  const pay = () =>
    request(`/api/bookings/${order.id}/payments`, { amount: 1 }, order.token);
  assert.equal((await pay()).status, 200);
  assert.equal((await pay()).status, 200);
  assert.equal(requests, 1);
  assert.equal(
    (await request(`/api/bookings/${order.id}/cancel`, {}, order.token)).status,
    409,
  );
  const callback = () =>
    request(`/api/payments/callback?Authority=${authority}&Status=OK`);
  assert.match((await callback()).headers.get("location"), /state=paid/);
  await callback();
  assert.equal(verifications, 1);
  const saved = await (
    await request(`/api/bookings/${order.id}`, undefined, order.token)
  ).json();
  assert.equal(saved.status, "paid");
  assert.equal(saved.payment.ref_id, "12345");
  assert.equal((await pay()).status, 409);
  await request(`/api/payments/callback?Authority=${authority}&Status=NOK`);
  assert.equal(
    (
      await (
        await request(`/api/bookings/${order.id}`, undefined, order.token)
      ).json()
    ).status,
    "paid",
  );
});
test("forged OK does not mark payment paid; cancellation and failure can retry", async (t) => {
  let n = 0;
  const gateway = {
    request: async () => ({
      authority: authority + ++n,
      url: "https://sandbox.zarinpal.com/pg/StartPay/test",
    }),
    verify: async () => ({ paid: false }),
  };
  const { request, book } = await setup(t, gateway),
    order = await book();
  await request(`/api/bookings/${order.id}/payments`, {}, order.token);
  const r = await request(
    `/api/payments/callback?Authority=${authority}1&Status=OK`,
  );
  assert.match(r.headers.get("location"), /state=failed/);
  assert.equal(
    (
      await (
        await request(`/api/bookings/${order.id}`, undefined, order.token)
      ).json()
    ).status,
    "awaiting_payment",
  );
  assert.equal(
    (await request(`/api/bookings/${order.id}/payments`, {}, order.token))
      .status,
    200,
  );
  await request(`/api/payments/callback?Authority=${authority}2&Status=NOK`);
  assert.equal(
    (await request(`/api/bookings/${order.id}/cancel`, {}, order.token)).status,
    200,
  );
  assert.match(
    (
      await request("/api/payments/callback?Authority=forged&Status=OK")
    ).headers.get("location"),
    /state=invalid/,
  );
});
test("temporary gateway failure keeps order retryable and unverified callbacks do not grant payment", async (t) => {
  let n = 0;
  const gateway = {
    request: async () => {
      if (++n === 1) throw Error("offline");
      return {
        authority,
        url: "https://sandbox.zarinpal.com/pg/StartPay/test",
      };
    },
    verify: async () => {
      throw Error("offline");
    },
  };
  const { request, book } = await setup(t, gateway),
    order = await book();
  assert.equal(
    (await request(`/api/bookings/${order.id}/payments`, {}, order.token))
      .status,
    502,
  );
  assert.equal(
    (await request(`/api/bookings/${order.id}/payments`, {}, order.token))
      .status,
    200,
  );
  assert.match(
    (
      await request(`/api/payments/callback?Authority=${authority}&Status=OK`)
    ).headers.get("location"),
    /state=unverified/,
  );
  assert.equal(
    (
      await (
        await request(`/api/bookings/${order.id}`, undefined, order.token)
      ).json()
    ).status,
    "awaiting_payment",
  );
});
test("Zarinpal adapter uses sandbox only, converts toman to rial, and accepts verified replay code 101", async () => {
  const calls = [];
  const gateway = createZarinpal({
    fetchImpl: async (url, options) => {
      calls.push({ url, body: JSON.parse(options.body) });
      return {
        ok: true,
        json: async () =>
          url.includes("request")
            ? { data: { code: 100, authority } }
            : { data: { code: 101, ref_id: 9876 } },
      };
    },
  });
  const result = await gateway.request({
    amountToman: 50000,
    callbackUrl: "http://127.0.0.1:5173/api/payments/callback",
    description: "test",
  });
  assert.match(result.url, /^https:\/\/sandbox.zarinpal.com\/pg\/StartPay\/S/);
  assert.equal(calls[0].body.amount, 500000);
  assert.equal(calls[0].body.currency, "IRR");
  const verified = await gateway.verify({ authority, amountToman: 50000 });
  assert.equal(verified.paid, true);
  assert.equal(verified.refId, "9876");
  assert.equal(calls[1].body.amount, 500000);
  assert.ok(
    calls.every((c) => c.url.startsWith("https://sandbox.zarinpal.com/")),
  );
});

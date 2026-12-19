// Explicitly opt-in network check. Never completes a charge, even in sandbox.
import assert from "node:assert/strict";
import { createApp } from "./app.js";
import { createZarinpal } from "./payments/zarinpal.js";
import { testAddress } from "./test-support.js";
const { app, db } = createApp(":memory:", {
  gateway: createZarinpal({ merchantId: process.env.ZARINPAL_MERCHANT_ID }),
});
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.on("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let cookie = "";
const post = (path, body, token) =>
  fetch(base + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
try {
  const registration = await post("/api/auth/register", {
    name: "تست سندباکس",
    phone: "09123456789",
    password: "sandbox-test-password",
  });
  assert.equal(registration.status, 201);
  cookie = registration.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  const created = await post("/api/bookings", {
    ...testAddress,
    service: "home-clean",
    city: "تهران",
    name: "تست سندباکس",
    phone: "09123456789",
    address: "نشانی فرضی تست اتصال",
    date: "2099-01-01",
  });
  assert.equal(created.status, 201);
  const order = await created.json();
  const started = await post(
    `/api/bookings/${order.id}/payments`,
    {},
    order.token,
  );
  assert.equal(started.status, 200);
  const { url } = await started.json();
  assert.ok(url.startsWith("https://sandbox.zarinpal.com/pg/StartPay/S"));
  console.log("PASS: real Zarinpal sandbox request and redirect URL.");
  const authority = url.split("/").at(-1);
  const unverified = await fetch(
    `${base}/api/payments/callback?Authority=${authority}&Status=OK`,
    { redirect: "manual" },
  );
  assert.ok(unverified.headers.get("location").includes("state=failed"));
  const state = await (
    await fetch(`${base}/api/bookings/${order.id}`, {
      headers: { Cookie: cookie },
    })
  ).json();
  assert.equal(state.status, "awaiting_payment");
  console.log(
    "PASS: real sandbox verification rejects an unpaid transaction; forged OK grants nothing.",
  );
  const retry = await post(
    `/api/bookings/${order.id}/payments`,
    {},
    order.token,
  );
  assert.equal(retry.status, 200);
  const retryAuthority = (await retry.json()).url.split("/").at(-1);
  const cancelled = await fetch(
    `${base}/api/payments/callback?Authority=${retryAuthority}&Status=NOK`,
    { redirect: "manual" },
  );
  assert.ok(cancelled.headers.get("location").includes("state=cancelled"));
  assert.equal(
    (await post(`/api/bookings/${order.id}/cancel`, {}, order.token)).status,
    200,
  );
  console.log(
    "PASS: payment retry, cancelled callback, and cancellation of unpaid order.",
  );
} finally {
  await new Promise((resolve) => server.close(resolve));
  db.close();
}

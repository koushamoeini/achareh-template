import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./app.js";
async function setup(t, options = {}) {
  const { app, db } = createApp(":memory:", options);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.on("listening", r));
  t.after(async () => {
    await new Promise((r) => server.close(r));
    db.close();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, options = {}) => fetch(base + path, options);
  return { request, db };
}
const booking = {
  service: "plumbing",
  city: "تهران",
  name: "کاربر امنیت",
  phone: "09123456789",
  address: "نشانی تست امنیت سفارش",
  date: "2099-01-01",
};
const post = (body) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
test("legacy bearer order can be moved into a new cookie session without exposing it to others", async (t) => {
  const { request } = await setup(t);
  const r = await request("/api/bookings", post(booking));
  const order = await r.json();
  const claim = post({});
  claim.headers.Authorization = `Bearer ${order.token}`;
  const migration = await request(`/api/bookings/${order.id}/claim`, claim);
  assert.equal(migration.status, 200);
  const cookie = migration.headers.get("set-cookie").split(";")[0];
  const saved = await (
    await request("/api/orders", { headers: { Cookie: cookie } })
  ).json();
  assert.equal(saved[0].id, order.id);
  assert.equal((await request(`/api/bookings/${order.id}`)).status, 404);
});
test("private HttpOnly sessions own only their orders and logout revokes access", async (t) => {
  const { request } = await setup(t);
  const created = await request("/api/bookings", post(booking));
  assert.equal(created.status, 201);
  const cookie = created.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
  assert.doesNotMatch(cookie, /Domain=/);
  const authCookie = cookie.split(";")[0],
    order = await created.json();
  assert.equal((await request(`/api/bookings/${order.id}`)).status, 404);
  assert.equal(
    (
      await request(`/api/bookings/${order.id}`, {
        headers: { Cookie: authCookie },
      })
    ).status,
    200,
  );
  assert.deepEqual(await (await request("/api/orders")).json(), []);
  const orders = await (
    await request("/api/orders", { headers: { Cookie: authCookie } })
  ).json();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].token_hash, undefined);
  const other = await request("/api/bookings", post(booking)),
    otherCookie = other.headers.get("set-cookie").split(";")[0];
  assert.equal(
    (
      await request(`/api/bookings/${order.id}`, {
        headers: { Cookie: otherCookie },
      })
    ).status,
    404,
  );
  const logout = post({});
  logout.headers.Cookie = authCookie;
  assert.equal((await request("/api/session/logout", logout)).status, 200);
  assert.equal(
    (
      await request(`/api/bookings/${order.id}`, {
        headers: { Cookie: authCookie },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request(`/api/bookings/${order.id}`, {
        headers: { Authorization: `Bearer ${order.token}` },
      })
    ).status,
    404,
  );
});
test("cross-origin writes, form posts, oversized JSON and malformed JSON are blocked", async (t) => {
  const { request } = await setup(t);
  const evil = post(booking);
  evil.headers.Origin = "https://attacker.example";
  assert.equal((await request("/api/bookings", evil)).status, 403);
  const fetchSite = post(booking);
  fetchSite.headers["Sec-Fetch-Site"] = "cross-site";
  assert.equal((await request("/api/bookings", fetchSite)).status, 403);
  assert.equal(
    (
      await request("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "name=attacker",
      })
    ).status,
    415,
  );
  assert.equal(
    (await request("/api/bookings", post({ address: "x".repeat(14000) })))
      .status,
    413,
  );
  assert.equal(
    (
      await request("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{oops",
      })
    ).status,
    400,
  );
});
test("security headers, CSP and API throttling apply; production fails closed on HTTP", async (t) => {
  const { request } = await setup(t);
  const response = await request("/api/services");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.match(
    response.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.match(
    response.headers.get("content-security-policy"),
    /script-src 'self' 'nonce-/,
  );
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-powered-by"), null);
  let last;
  for (let i = 0; i < 31; i++) last = await request("/api/bookings", post({}));
  assert.equal(last.status, 429);
  assert.ok(last.headers.get("retry-after"));
  assert.throws(
    () =>
      createApp(":memory:", {
        production: true,
        baseUrl: "http://example.com",
      }),
    /HTTPS/,
  );
});
test("production session cookie is Secure, host scoped and expires", async (t) => {
  const { request, db } = await setup(t, {
    production: true,
    baseUrl: "https://kmoeini.ir",
  });
  const r = await request("/api/bookings", post(booking));
  const cookie = r.headers.get("set-cookie");
  assert.match(cookie, /__Host-khaneyar_session=/);
  assert.match(cookie, /Secure/);
  assert.match(r.headers.get("strict-transport-security"), /max-age=/);
  db.prepare("UPDATE browser_sessions SET expires_at=0").run();
  const order = await r.json();
  assert.equal(
    (
      await request(`/api/bookings/${order.id}`, {
        headers: { Cookie: cookie.split(";")[0] },
      })
    ).status,
    404,
  );
});

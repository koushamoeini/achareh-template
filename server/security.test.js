import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./app.js";
import {
  startTestApp,
  testAddress,
  approveSpecialist,
} from "./test-support.js";

test("admin account filters and suspension preserve the account but end its sessions", async (t) => {
  const { db, client } = await startTestApp(t);
  const admin = client();
  const customer = client();
  const password = "account-management-test";
  const register = async (browser, phone, name) =>
    (await (await browser.request("/api/auth/register", { name, phone, password })).json()).user;
  const manager = await register(admin, "09123456880", "Test Admin");
  const target = await register(customer, "09123456881", "Test Customer");
  db.prepare("INSERT INTO site_admins VALUES (?)").run(manager.id);
  const base = "/api/admin/users";
  const path = `${base}/${target.id}`;
  assert.equal((await customer.request(path)).status, 403);
  const filtered = await (await admin.request(`${base}?page=1&role=customer&q=09123456881`)).json();
  assert.deepEqual(filtered.rows.map(({ id }) => id), [target.id]);
  const details = await (await admin.request(path)).json();
  assert.equal(details.user.password_hash, undefined);
  assert.equal(details.wallet, null);
  const changes = {
    name: "Edited Customer", admin: false, support: false,
    identityReviewer: false, suspended: true, revokeSessions: false,
  };
  assert.equal((await admin.request(path, changes, {}, "PATCH")).status, 200);
  assert.equal((await customer.request("/api/dashboard")).status, 401);
  assert.equal((await customer.request("/api/auth/login", { phone: target.phone, password })).status, 403);
  assert.equal((await admin.request(path, { ...changes, suspended: false }, {}, "PATCH")).status, 200);
  assert.equal((await customer.request("/api/auth/login", { phone: target.phone, password })).status, 200);
  const restored = await (await admin.request(path)).json();
  assert.equal(restored.user.name, "Edited Customer");
  assert.equal(restored.activity.length, 2);
});

test("support links are restricted to the customer's requests or specialist's completed jobs", async (t) => {
  const { db, client } = await startTestApp(t);
  const owner = client(),
    specialist = client(),
    other = client(),
    guest = client();
  async function register(browser, phone, role) {
    const response = await browser.request("/api/auth/register", {
      name: "Support Fixture",
      phone,
      role,
      password: "support-test-password",
    });
    assert.equal(response.status, 201);
    return (await response.json()).user.id;
  }
  const ownerId = await register(owner, "09123456752", "customer");
  const specialistId = await register(
    specialist,
    "09123456753",
    "professional",
  );
  const otherId = await register(other, "09123456754", "customer");
  db.prepare(
    `INSERT INTO professional_profiles (user_id,city,specialties,accepting) VALUES(?,?,?,1)
     ON CONFLICT(user_id) DO UPDATE SET city=excluded.city,specialties=excluded.specialties,accepting=excluded.accepting`,
  ).run(specialistId, "تهران", '["plumbing"]');
  for (const [id, customer, status, selected] of [
    ["complete", ownerId, "completed", "chosen"],
    ["open", ownerId, "open", null],
    ["other", otherId, "open", null],
  ]) {
    db.prepare(
      `INSERT INTO work_requests (id,customer,service,title,description,city,created,status,selected)
      VALUES(?,?,'plumbing',?,'example description','تهران','2026-12-03T08:00:00Z',?,?)`,
    ).run(id, customer, id, status, selected);
  }
  db.prepare(
    "INSERT INTO work_conversations(id,work,professional,created) VALUES('chosen','complete',?,'2026-12-03T08:00:00Z')",
  ).run(specialistId);
  const options = "/api/support/requests";
  assert.equal((await guest.request(options)).status, 401);
  const ids = async (browser) =>
    (await (await browser.request(options)).json()).map((work) => work.id);
  assert.deepEqual(await ids(owner), ["complete", "open"]);
  assert.deepEqual(await ids(specialist), ["complete"]);
  const create = (browser, requestId) =>
    browser.request("/api/support/tickets", {
      requestId,
      subject: "Example",
      body: "Help with this request",
    });
  assert.equal((await create(owner, "other")).status, 400);
  assert.equal((await create(specialist, "open")).status, 400);
  const created = await create(specialist, "complete");
  assert.equal(created.status, 201);
  const { id } = await created.json();
  db.prepare("INSERT INTO site_support VALUES(?)").run(otherId);
  const ticket = await (await other.request(`/api/staff/tickets/${id}`)).json();
  assert.equal(ticket.requesterRole, "professional");
  assert.equal(ticket.requestId, "complete");
  assert.equal(ticket.requestTitle, "complete");
  const general = await create(owner, "");
  assert.equal(general.status, 201);
});

test("support tickets isolate owners and support staff cannot edit the site", async (t) => {
  const { db, client } = await startTestApp(t);
  const owner = client(),
    agent = client(),
    guest = client();
  for (const [browser, phone] of [
    [owner, "09123456750"],
    [agent, "09123456751"],
  ]) {
    assert.equal(
      (
        await browser.request("/api/auth/register", {
          name: "Support Test",
          phone,
          role: "customer",
          password: "test-support-password",
        })
      ).status,
      201,
    );
  }
  const { user } = await (await agent.request("/api/auth/me")).json();
  const inbox = "/api/staff/tickets";
  const tickets = "/api/support/tickets";
  assert.equal((await guest.request(tickets)).status, 401);
  assert.equal((await agent.request(inbox)).status, 403);
  const creation = await owner.request(tickets, {
    subject: "Order question",
    body: "Please help",
  });
  assert.equal(creation.status, 201);
  const { id } = await creation.json();
  assert.equal((await agent.request(`${tickets}/${id}`)).status, 404);
  assert.equal(
    (await agent.request(`${tickets}/${id}`, { body: "Wrong account" })).status,
    404,
  );
  db.prepare("INSERT INTO site_support VALUES (?)").run(user.id);
  assert.equal((await (await agent.request(inbox)).json())[0].id, id);
  assert.equal(
    (
      await agent.request(
        "/api/admin/site-notice",
        { body: "No access" },
        {},
        "PUT",
      )
    ).status,
    403,
  );
  assert.equal(
    (await agent.request(`${inbox}/${id}`, { body: "Support reply" })).status,
    201,
  );
  const detail = await (await owner.request(`${tickets}/${id}`)).json();
  assert.deepEqual(
    detail.messages.map(({ staff, body }) => [staff, body]),
    [
      [0, "Please help"],
      [1, "Support reply"],
    ],
  );
  assert.equal(
    (await agent.request(`${inbox}/${id}/status`, { closed: true }, {}, "PUT"))
      .status,
    403,
  );
  assert.equal((await agent.request("/api/workspace")).status, 403);
  assert.equal((await agent.request("/api/admin/users")).status, 403);
  db.prepare("INSERT INTO site_admins VALUES (?)").run(user.id);
  const staffDetail = await (await agent.request(`${inbox}/${id}`)).json();
  assert.equal(staffDetail.messages[1].staffAuthor, user.name);
  assert.equal((await agent.request("/api/admin/users")).status, 200);
  assert.equal(
    (await agent.request(`${inbox}/${id}/status`, { closed: true }, {}, "PUT"))
      .status,
    200,
  );
  assert.equal(
    (await owner.request(`${tickets}/${id}`, { body: "Closed ticket" })).status,
    409,
  );
  assert.equal(
    (
      await agent.request(
        "/api/admin/site-notice",
        { body: "Published" },
        {},
        "PUT",
      )
    ).status,
    200,
  );
  assert.equal(
    (await (await guest.request("/api/site-notice")).json()).body,
    "Published",
  );
});

test("assigned jobs stay private and reassignment preserves the original specialist's history", async (t) => {
  const { db, client } = await startTestApp(t);
  const owner = client(),
    admin = client(),
    first = client(),
    second = client();
  async function register(browser, phone, role) {
    const response = await browser.request("/api/auth/register", {
      name: "History test",
      phone,
      role,
      password: "history-test-password",
    });
    assert.equal(response.status, 201);
    const user = (await response.json()).user;
    if (role === "professional") approveSpecialist(db, user.id);
    return user;
  }
  const customer = await register(owner, "09123456760", "customer");
  const manager = await register(admin, "09123456761", "customer");
  const a = await register(first, "09123456762", "professional");
  const b = await register(second, "09123456763", "professional");
  db.prepare("INSERT INTO site_admins VALUES (?)").run(manager.id);
  for (const browser of [first, second]) {
    const profile = await browser.request(
      "/api/professional/profile",
      { city: "تهران", specialties: ["plumbing"], accepting: true },
      {},
      "PUT",
    );
    assert.equal(profile.status, 200);
  }
  const response = await owner.request("/api/bookings", {
    ...testAddress,
    service: "plumbing",
    name: customer.name,
    phone: customer.phone,
    city: "تهران",
    address: "نشانی آزمایشی سفارش شماره یک",
    date: "2099-01-01",
  });
  assert.equal(response.status, 201);
  const { id } = await response.json();
  const path = `/api/admin/orders/${id}/assignment`;
  const assign = (browser, professionalId) =>
    browser.request(path, { professionalId }, {}, "PUT");
  const history = async (browser) =>
    await (await browser.request("/api/professional/orders")).json();
  assert.equal((await assign(owner, a.id)).status, 403);
  assert.equal((await assign(admin, a.id)).status, 404);
  db.prepare("UPDATE order_details SET status='paid' WHERE booking_id=?").run(
    id,
  );
  assert.equal((await assign(admin, customer.id)).status, 400);
  assert.equal((await assign(admin, a.id)).status, 200);
  assert.equal((await assign(admin, a.id)).status, 200);
  assert.deepEqual(await history(second), []);
  const [current] = await history(first);
  assert.equal(current.id, id);
  assert.equal(current.endedAt, null);
  assert.equal(current.phone, undefined);
  assert.equal(current.address, undefined);
  assert.equal((await assign(admin, b.id)).status, 200);
  let previous = await history(first);
  assert.equal(previous.length, 1);
  assert.ok(previous[0].endedAt);
  assert.equal((await history(second))[0].id, id);
  assert.equal((await owner.request("/api/professional/orders")).status, 403);
  assert.equal((await second.request(`/api/bookings/${id}`)).status, 403);
  assert.equal((await (await owner.request("/api/orders")).json())[0].id, id);
  const cloneBooking = db.prepare(
    `INSERT INTO bookings SELECT ?,service,city,name,phone,address,date,created_at FROM bookings WHERE id=?`,
  );
  const cloneDetails = db.prepare(
    `INSERT INTO order_details (booking_id,token_hash,slot,quantity,status) SELECT ?,token_hash,slot,quantity,'cancelled' FROM order_details WHERE booking_id=?`,
  );
  const link = db.prepare("INSERT INTO user_orders VALUES (?,?)");
  db.exec("BEGIN");
  for (let i = 0; i < 101; i++) {
    const historicalId = `older-${i}`;
    cloneBooking.run(historicalId, id);
    cloneDetails.run(historicalId, id);
    link.run(historicalId, customer.id);
  }
  db.exec("COMMIT");
  const customerHistory = await (await owner.request("/api/orders")).json();
  assert.equal(customerHistory.length, 102);
  assert.equal(customerHistory.at(-1).id, id);
});

test("local SMS codes are bound to the account role and action and consumed only once", async (t) => {
  const { client, db } = await startTestApp(t, { smsSandbox: true });
  const browser = client();
  const credentials = {
    name: "SMS test",
    phone: "09123456770",
    password: "sms-test-password",
    role: "customer",
  };
  const issue = async (purpose) => {
    const response = await browser.request("/api/auth/sms/sandbox", {
      ...credentials,
      ...(purpose === "login" && { nationalId: "۰۰۰۰۰۰۰۰۱۹" }),
      purpose,
    });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.match(result.sandboxCode, /^\d{6}$/);
    return { challengeId: result.challengeId, smsCode: result.sandboxCode };
  };
  assert.equal(
    (await browser.request("/api/auth/register", credentials)).status,
    400,
  );
  const registration = await issue("register");
  assert.equal(
    (
      await browser.request("/api/auth/register", {
        ...credentials,
        ...registration,
        role: "professional",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await browser.request("/api/auth/register", {
        ...credentials,
        ...registration,
      })
    ).status,
    201,
  );
  await browser.request("/api/auth/logout", {});
  const login = await issue("login");
  assert.equal(
    (
      await browser.request("/api/auth/login", {
        ...credentials,
        ...login,
        smsCode: "000000",
      })
    ).status,
    400,
  );
  assert.equal(
    (await browser.request("/api/auth/login", { ...credentials, ...login }))
      .status,
    200,
  );
  await browser.request("/api/auth/logout", {});
  assert.equal(
    (await browser.request("/api/auth/login", { ...credentials, ...login }))
      .status,
    400,
  );
  assert.equal(
    db
      .prepare("PRAGMA table_info(users)")
      .all()
      .some((column) => column.name.includes("national")),
    false,
  );
});

test("production keeps the local SMS login sandbox disabled", async (t) => {
  const { client } = await startTestApp(t, {
    production: true,
    baseUrl: "https://localhost",
    smsSandbox: true,
  });
  const browser = client();
  const response = await browser.request("/api/auth/sms/sandbox", {});
  assert.equal(response.status, 404);
  assert.equal(
    (await (await browser.request("/api/auth/me")).json()).smsSandbox,
    undefined,
  );
});

test("only granted admins can publish campaigns and the public feed respects schedule and placement", async (t) => {
  const { db, client } = await startTestApp(t);
  const guest = client(),
    signed = client();
  const credentials = {
    name: "Campaign test",
    phone: "09123456771",
    password: "campaign-test-password",
    admin: true,
  };
  const campaign = {
    sponsor: "Example Company",
    title: "Example campaign",
    message: "Example copy",
    cta: "Read more",
    url: "https://example.com/offer",
    placement: "banner",
    enabled: true,
  };
  const adminPath = "/api/admin/ads";
  assert.equal((await guest.request(adminPath, campaign)).status, 401);
  const registration = await signed.request("/api/auth/register", credentials);
  assert.equal(registration.status, 201);
  const { user } = await registration.json();
  assert.equal((await signed.request(adminPath, campaign)).status, 403);
  db.prepare("INSERT INTO site_admins VALUES (?)").run(user.id);
  assert.equal(
    (await (await signed.request("/api/auth/me")).json()).user.admin,
    true,
  );
  assert.equal(
    (
      await signed.request(adminPath, {
        ...campaign,
        url: "http://example.com",
      })
    ).status,
    400,
  );
  const creation = await signed.request(adminPath, {
    ...campaign,
    starts_at: Date.now() + 60_000,
  });
  assert.equal(creation.status, 201);
  const { id } = await creation.json();
  const feed = async () => await (await guest.request("/api/ads")).json();
  assert.deepEqual(await feed(), { banner: null, popup: null });
  assert.equal(
    (await signed.request(`${adminPath}/${id}`, campaign, {}, "PUT")).status,
    200,
  );
  assert.equal((await feed()).banner.id, id);
  assert.equal(
    (
      await signed.request(
        `${adminPath}/${id}`,
        { ...campaign, placement: "popup" },
        {},
        "PUT",
      )
    ).status,
    200,
  );
  assert.equal((await feed()).popup.id, id);
  assert.equal((await feed()).banner, null);
  assert.equal(
    (
      await signed.request(
        `${adminPath}/${id}`,
        { ...campaign, ends_at: Date.now() - 1000 },
        {},
        "PUT",
      )
    ).status,
    200,
  );
  assert.deepEqual(await feed(), { banner: null, popup: null });
  assert.equal(
    (
      await signed.request(
        `${adminPath}/${id}`,
        { ...campaign, enabled: false },
        {},
        "PUT",
      )
    ).status,
    200,
  );
  assert.deepEqual(await feed(), { banner: null, popup: null });
  assert.equal(
    (await signed.request(`${adminPath}/${id}`, {}, {}, "DELETE")).status,
    200,
  );
  assert.deepEqual(await (await signed.request(adminPath)).json(), []);
  db.prepare("DELETE FROM site_admins WHERE user_id=?").run(user.id);
  assert.equal((await signed.request(adminPath)).status, 403);
});

test("professional accounts manage their own profile apart from customer orders and addresses", async (t) => {
  const { client, db } = await startTestApp(t);
  const customer = client(),
    professional = client(),
    other = client(),
    guest = client();
  const credentials = {
    name: "کاربر آزمایشی",
    phone: "09123456780",
    password: "long-test-password",
    role: "professional",
  };
  const profile = {
    city: "تهران",
    specialties: ["plumbing"],
    accepting: true,
  };
  const route = "/api/professional/profile";
  assert.equal((await guest.request(route)).status, 401);
  assert.equal(
    (
      await customer.request("/api/auth/register", {
        ...credentials,
        role: "customer",
        phone: "09123456781",
      })
    ).status,
    201,
  );
  assert.equal((await customer.request(route, profile, {}, "PUT")).status, 403);
  const registered = await professional.request(
    "/api/auth/register",
    credentials,
  );
  assert.equal(registered.status, 201);
  const registeredUser = (await registered.json()).user;
  assert.equal(registeredUser.role, "professional");
  approveSpecialist(db, registeredUser.id);
  assert.equal(
    (
      await guest.request("/api/auth/login", {
        ...credentials,
        role: "customer",
      })
    ).status,
    401,
  );
  assert.equal((await professional.request("/api/bookings", {})).status, 403);
  assert.equal((await professional.request("/api/orders")).status, 403);
  assert.equal((await professional.request("/api/addresses")).status, 403);
  assert.equal(
    (
      await professional.request(
        route,
        { ...profile, specialties: ["unknown"] },
        {},
        "PUT",
      )
    ).status,
    400,
  );
  assert.equal(
    (await professional.request(route, profile, {}, "PUT")).status,
    200,
  );
  assert.equal(
    (
      await other.request("/api/auth/register", {
        ...credentials,
        phone: "09123456782",
      })
    ).status,
    201,
  );
  const emptyProfile = await (await other.request(route)).json();
  assert.equal(emptyProfile.profile, null);
  assert.equal(emptyProfile.exams, undefined);
  assert.equal(
    (await guest.request("/api/auth/login", credentials)).status,
    200,
  );
  assert.deepEqual(
    (await (await guest.request(route)).json()).profile,
    profile,
  );
});
const registration = {
  name: "کاربر حساب",
  phone: "09123456789",
  password: "secure-test-password",
};
const booking = {
  service: "plumbing",
  city: "تهران",
  name: "کاربر حساب",
  phone: "09123456789",
  address: "خیابان نمونه، کوچه آزمایشی، پلاک ۱۲",
  date: "2099-01-01",
  ...testAddress,
};
test("accounts are mandatory for purchase; passwords are hashed and login survives a new browser", async (t) => {
  const { client, db } = await startTestApp(t);
  const guest = client();
  assert.equal((await guest.request("/api/bookings", booking)).status, 401);
  const alice = client(),
    registered = await alice.request("/api/auth/register", registration);
  assert.equal(registered.status, 201);
  const set = registered.headers.get("set-cookie");
  assert.match(set, /HttpOnly/);
  assert.match(set, /SameSite=Lax/);
  assert.match(
    db.prepare("SELECT password_hash FROM users").get().password_hash,
    /^scrypt\$32768\$/,
  );
  assert.ok(!JSON.stringify(await registered.json()).includes("password"));
  const created = await alice.request("/api/bookings", booking);
  assert.equal(created.status, 201);
  const order = await created.json();
  assert.equal(order.token, undefined);
  assert.equal((await guest.request(`/api/bookings/${order.id}`)).status, 404);
  assert.equal(
    (await guest.request(`/api/bookings/${order.id}/payments`, {})).status,
    401,
  );
  const mobile = client();
  assert.equal(
    (
      await mobile.request("/api/auth/login", {
        phone: registration.phone,
        password: "wrong",
      })
    ).status,
    401,
  );
  assert.equal(
    (await mobile.request("/api/auth/login", registration)).status,
    200,
  );
  const orders = await (await mobile.request("/api/orders")).json();
  assert.equal(orders[0].id, order.id);
  assert.equal(orders[0].location.plaque, "12");
  assert.equal(orders[0].location.latitude, 35.7);
  assert.equal((await mobile.request("/api/auth/logout", {})).status, 200);
  assert.equal((await mobile.request(`/api/bookings/${order.id}`)).status, 404);
  assert.equal(
    (await mobile.request("/api/auth/login", registration)).status,
    200,
  );
});
test("accounts cannot read other orders or saved addresses, and location/plaque are validated on the server", async (t) => {
  const { client, base } = await startTestApp(t),
    alice = client(),
    bob = client();
  await alice.request("/api/auth/register", registration);
  await bob.request("/api/auth/register", {
    ...registration,
    phone: "09123456780",
  });
  const order = await (await alice.request("/api/bookings", booking)).json();
  assert.equal((await bob.request(`/api/bookings/${order.id}`)).status, 404);
  assert.deepEqual(await (await bob.request("/api/orders")).json(), []);
  for (const invalid of [
    { latitude: null },
    { longitude: 0 },
    { plaque: "" },
    { postalCode: "123" },
    { latitude: 32, longitude: 51.4 },
    { street: "x" },
  ])
    assert.equal(
      (await alice.request("/api/bookings", { ...booking, ...invalid })).status,
      400,
    );
  const address = await (
    await alice.request("/api/addresses", {
      ...testAddress,
      city: "تهران",
      title: "منزل",
    })
  ).json();
  assert.ok(address.id);
  assert.equal((await (await bob.request("/api/addresses")).json()).length, 0);
  const cookie = [...bob.jar].map(([k, v]) => `${k}=${v}`).join("; ");
  assert.equal(
    (
      await fetch(`${base}/api/addresses/${address.id}`, {
        method: "DELETE",
        body: "{}",
        headers: { Cookie: cookie, "Content-Type": "application/json" },
      })
    ).status,
    404,
  );
});
test("registration validation, session rotation, password change and expiry are enforced", async (t) => {
  const { client, db } = await startTestApp(t),
    a = client(),
    b = client();
  assert.equal(
    (
      await a.request("/api/auth/register", {
        ...registration,
        password: "short",
      })
    ).status,
    400,
  );
  await a.request("/api/auth/register", registration);
  assert.equal(
    (await b.request("/api/auth/register", registration)).status,
    409,
  );
  await b.request("/api/auth/login", registration);
  const oldCookie = [...a.jar.values()][0];
  assert.equal(
    (
      await a.request("/api/auth/password", {
        currentPassword: registration.password,
        newPassword: "different-secure-password",
      })
    ).status,
    200,
  );
  assert.notEqual([...a.jar.values()][0], oldCookie);
  assert.equal((await (await b.request("/api/auth/me")).json()).user, null);
  assert.equal((await b.request("/api/auth/login", registration)).status, 401);
  assert.equal(
    (
      await b.request("/api/auth/login", {
        ...registration,
        password: "different-secure-password",
      })
    ).status,
    200,
  );
  db.prepare("UPDATE account_sessions SET expires_at=0").run();
  assert.equal((await (await b.request("/api/auth/me")).json()).user, null);
});
test("CSRF, request size, MIME type, headers and throttling remain enforced", async (t) => {
  const { client, base } = await startTestApp(t);
  const a = client();
  assert.equal(
    (
      await a.request("/api/auth/register", registration, {
        Origin: "https://attacker.example",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await a.request("/api/auth/register", registration, {
        "Sec-Fetch-Site": "cross-site",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(base + "/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: "{}",
      })
    ).status,
    415,
  );
  assert.equal(
    (await a.request("/api/bookings", { address: "x".repeat(14000) })).status,
    413,
  );
  const response = await a.request("/api/services");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.match(
    response.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.match(
    response.headers.get("content-security-policy"),
    /tile.openstreetmap.org/,
  );
  assert.match(
    response.headers.get("content-security-policy"),
    /img-src[^;]*blob:/,
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-powered-by"), null);
  let last;
  for (let i = 0; i < 31; i++) last = await a.request("/api/bookings", {});
  assert.equal(last.status, 429);
  assert.throws(
    () =>
      createApp(":memory:", {
        production: true,
        baseUrl: "http://example.com",
      }),
    /HTTPS/,
  );
});
test("production cookies are secure and credentials are scoped to the deployed host", async (t) => {
  const { client } = await startTestApp(t, {
    production: true,
    baseUrl: "https://achareh.kmoeini.ir",
  });
  const r = await client().request("/api/auth/register", registration);
  assert.match(r.headers.get("set-cookie"), /__Host-khaneyar_account=/);
  assert.match(r.headers.get("set-cookie"), /Secure/);
  assert.doesNotMatch(r.headers.get("set-cookie"), /Domain=/);
  assert.match(r.headers.get("strict-transport-security"), /max-age=/);
});
test("existing guest records remain intact and transfer only from their own browser session on signup", async (t) => {
  const { client, db } = await startTestApp(t);
  const id = "00000000-0000-4000-8000-000000000123",
    hash = "a".repeat(64),
    token = "b".repeat(64);
  const { createHash } = await import("node:crypto");
  const cookieHash = createHash("sha256").update(token).digest("hex");
  db.prepare("INSERT INTO bookings VALUES (?,?,?,?,?,?,?,?)").run(
    id,
    "plumbing",
    "تهران",
    "کاربر قبلی",
    "09123456789",
    "نشانی قبلی",
    "2099-01-01",
    new Date().toISOString(),
  );
  db.prepare(
    "INSERT INTO order_details (booking_id,token_hash,slot,quantity,status) VALUES (?,?,?,?,?)",
  ).run(id, hash, "09:00-12:00", 1, "awaiting_payment");
  db.prepare("INSERT INTO browser_sessions VALUES (?,?)").run(
    cookieHash,
    Date.now() + 100000,
  );
  db.prepare("INSERT INTO browser_orders VALUES (?,?)").run(cookieHash, id);
  const a = client();
  a.jar.set("khaneyar_session", token);
  await a.request("/api/auth/register", registration);
  assert.equal((await (await a.request("/api/orders")).json())[0].id, id);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM bookings").get().n, 1);
});

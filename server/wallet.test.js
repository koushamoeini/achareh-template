import { test } from "node:test";
import assert from "node:assert/strict";
import { startTestApp, approveSpecialist } from "./test-support.js";

async function register(browser, suffix, role = "professional") {
  const response = await browser.request("/api/auth/register", {
    name: "Wallet user",
    phone: `091234567${suffix}`,
    password: "wallet-test-password",
    role,
  });
  assert.equal(response.status, 201);
  return (await response.json()).user;
}

test("wallet isolates balances, validates top-ups and credits verified callbacks exactly once", async (t) => {
  let sequence = 0,
    verificationFails = false,
    paid = true;
  const requested = [],
    verified = [];
  const { client, db } = await startTestApp(t, {
    gateway: {
      async request(values) {
        requested.push(values);
        const authority = `S${String(++sequence).padStart(35, "0")}`;
        return {
          authority,
          url: `https://sandbox.zarinpal.com/pg/StartPay/${authority}`,
        };
      },
      async verify(values) {
        verified.push(values);
        if (verificationFails) throw Error("temporary network failure");
        return { paid, refId: values.authority };
      },
    },
  });
  const owner = client(),
    other = client(),
    customer = client(),
    locked = client();
  const user = await register(owner, "80"),
    unrelated = await register(other, "81");
  await register(customer, "82", "customer");
  await register(locked, "83");
  approveSpecialist(db, user.id);
  approveSpecialist(db, unrelated.id);
  const path = "/api/professional/wallet";
  assert.equal((await client().request(path)).status, 401);
  assert.equal((await customer.request(path)).status, 403);
  assert.equal((await locked.request(path)).status, 403);
  for (const amount of [0, -10000, 9999, 5000001, 10000.1, "100000", null])
    assert.equal(
      (await owner.request(`${path}/topups`, { amount })).status,
      400,
    );
  assert.equal(
    (
      await owner.request(
        `${path}/topups`,
        { amount: 100000 },
        { Origin: "https://other.example" },
      )
    ).status,
    403,
  );
  const topup = await owner.request(`${path}/topups`, {
    amount: 100000,
    userId: unrelated.id,
  });
  assert.equal(topup.status, 201);
  const payment = await topup.json(),
    authority = payment.url.split("/").at(-1);
  assert.equal(requested[0].amountToman, 100000);
  assert.match(requested[0].callbackUrl, /\/api\/wallet\/callback$/);
  assert.deepEqual(await (await owner.request(path)).json(), {
    sandbox: true,
    balance: 0,
    charges: [],
    transactions: [
      {
        ...db
          .prepare(
            "SELECT id,amount,status,ref_id AS reference,created_at AS createdAt FROM wallet_payments",
          )
          .get(),
        url: payment.url,
      },
    ],
  });
  assert.equal(
    (await owner.request(`${path}/topups`, { amount: 200000 })).status,
    200,
  );
  assert.equal(requested.length, 1);
  const callback = `/api/wallet/callback?Authority=${authority}&Status=OK&amount=5000000`;
  verificationFails = true;
  assert.match(
    (await client().request(callback)).headers.get("location"),
    /payment=unverified$/,
  );
  assert.equal((await (await owner.request(path)).json()).balance, 0);
  verificationFails = false;
  const results = await Promise.all([
    client().request(callback),
    client().request(callback),
  ]);
  for (const response of results)
    assert.match(response.headers.get("location"), /payment=paid$/);
  await client().request(callback);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM wallet_ledger").get().n,
    1,
  );
  assert.equal((await (await owner.request(path)).json()).balance, 100000);
  assert.equal((await (await other.request(path)).json()).balance, 0);
  assert.equal(
    (await (await other.request(path)).json()).transactions.length,
    0,
  );
  assert.ok(verified.every((v) => v.amountToman === 100000));
  assert.match(
    (
      await client().request("/api/wallet/callback?Authority=bad&Status=OK")
    ).headers.get("location"),
    /payment=invalid$/,
  );
  const next = await (
    await owner.request(`${path}/topups`, { amount: 50000 })
  ).json();
  const second = next.url.split("/").at(-1);
  assert.match(
    (
      await client().request(
        `/api/wallet/callback?Authority=${second}&Status=NOK`,
      )
    ).headers.get("location"),
    /payment=cancelled$/,
  );
  assert.equal((await (await owner.request(path)).json()).balance, 100000);
  const unpaid = await (
    await owner.request(`${path}/topups`, { amount: 50000 })
  ).json();
  paid = false;
  assert.match(
    (
      await client().request(
        `/api/wallet/callback?Authority=${unpaid.url.split("/").at(-1)}&Status=OK`,
      )
    ).headers.get("location"),
    /payment=failed$/,
  );
  assert.equal((await (await owner.request(path)).json()).balance, 100000);
});

test("dashboard summaries are scoped to the signed-in user and specialist's city and specialties", async (t) => {
  const { client, db } = await startTestApp(t);
  const customer = client(),
    stranger = client(),
    specialist = client();
  const user = await register(customer, "84", "customer");
  const other = await register(stranger, "85", "customer");
  const pro = await register(specialist, "86");
  assert.equal((await client().request("/api/dashboard")).status, 401);
  assert.equal(
    (await (await specialist.request("/api/dashboard")).json()).documentsReady,
    false,
  );
  approveSpecialist(db, pro.id);
  db.prepare("INSERT INTO professional_profiles VALUES (?,?,?,1)").run(
    pro.id,
    "تهران",
    JSON.stringify(["plumbing"]),
  );
  db.prepare("INSERT INTO professional_work_areas VALUES (?,?,?)").run(
    pro.id,
    "تهران",
    "منطقه 1",
  );
  const insert = db.prepare(
    "INSERT INTO work_requests (id,customer,service,title,description,city,created,status) VALUES (?,?,?,?,?,?,?,?)",
  );
  for (const [id, owner, service, city, status] of [
    ["mine-open", user.id, "plumbing", "تهران", "open"],
    ["else-open", other.id, "plumbing", "تهران", "open"],
    ["else-city", other.id, "plumbing", "کرج", "open"],
    ["else-service", other.id, "washer", "تهران", "open"],
    ["mine-completed", user.id, "plumbing", "تهران", "completed"],
  ])
    insert.run(
      id,
      owner,
      service,
      "درخواست نمونه",
      "شرح درخواست نمونه",
      city,
      new Date().toISOString(),
      status,
    );
  for (const id of [
    "mine-open",
    "else-open",
    "else-city",
    "else-service",
    "mine-completed",
  ])
    db.prepare("INSERT INTO work_request_districts VALUES (?,?)").run(
      id,
      "منطقه 1",
    );
  const mine = await (await customer.request("/api/dashboard")).json();
  assert.equal(mine.open, 1);
  assert.equal(mine.completed, 1);
  assert.equal(mine.recent.length, 2);
  assert.ok(mine.recent.every((w) => w.id.startsWith("mine-")));
  const expert = await (await specialist.request("/api/dashboard")).json();
  assert.equal(expert.open, 2);
  assert.equal(expert.completed, 0);
  assert.equal(expert.specialties, 1);
  assert.equal(expert.documentsReady, true);
  assert.equal(expert.balance, 0);
  assert.equal(expert.recent.length, 0);
});

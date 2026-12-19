import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { serviceName } from "./catalog/catalog.js";
import {
  startTestApp,
  testAddress,
  approveSpecialist,
} from "./test-support.js";

test("specialties can be saved without a quiz after uploading documents", async (t) => {
  const { client, db } = await startTestApp(t);
  const browser = client();
  const user = await register(browser, "51", "professional");
  approveSpecialist(db, user.id);
  const response = await put(browser, "/api/professional/profile", {
    city: "تهران",
    specialties: ["decor-61a95b9e73"],
    accepting: true,
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).profile.specialties, [
    "decor-61a95b9e73",
  ]);
  assert.equal(
    (await browser.request("/api/professional/exams/decor-61a95b9e73")).status,
    404,
  );
});
test("OTP-bound identity, private files and staff approval unlock a new specialist", async (t) => {
  const identityMediaDirectory = mkdtempSync(
    join(tmpdir(), "hfh-identity-test-"),
  );
  t.after(() =>
    rmSync(identityMediaDirectory, { recursive: true, force: true }),
  );
  let checks = 0;
  const { client, db, base } = await startTestApp(t, {
    production: true,
    baseUrl: "https://achareh.kmoeini.ir",
    specialistSignupSandbox: true,
    identityMediaDirectory,
    nationalMatchProvider: async () => {
      checks++;
      return true;
    },
  });
  const browser = client(),
    support = client(),
    customer = client(),
    admin = client();
  const customerAccount = await register(customer, "81", "customer");
  const supportAccount = await register(support, "82", "customer");
  const adminAccount = await register(admin, "83", "customer");
  db.prepare("INSERT INTO site_support VALUES (?)").run(supportAccount.id);
  db.prepare("INSERT INTO site_admins VALUES (?)").run(adminAccount.id);
  assert.ok(customerAccount.id);
  const fields = {
    firstName: "Specialist",
    lastName: "Demo",
    phone: "09123456759",
    password: "onboarding-password",
    role: "professional",
    nationalId: "1234567890",
  };
  const issue = await browser.request("/api/auth/sms/sandbox", {
    phone: fields.phone,
    role: fields.role,
    purpose: "register",
  });
  assert.equal(issue.status, 200);
  const { challengeId, sandboxCode } = await issue.json();
  const verified = { phone: fields.phone, challengeId, smsCode: sandboxCode };
  const registerSpecialist = (nationalId = fields.nationalId) =>
    browser.request("/api/auth/register", {
      ...fields,
      ...verified,
      nationalId,
    });
  const match = (nationalId = fields.nationalId) =>
    browser.request("/api/auth/sms/confirm-national-id", {
      ...verified,
      nationalId,
    });
  assert.equal((await match()).status, 400);
  assert.equal((await registerSpecialist()).status, 400);
  assert.equal(
    (await browser.request("/api/auth/sms/confirm-specialist", verified))
      .status,
    200,
  );
  assert.equal((await registerSpecialist()).status, 400);
  assert.equal((await match("123")).status, 400);
  assert.equal((await match()).status, 200);
  assert.equal((await match()).status, 200);
  assert.equal((await match("0987654321")).status, 409);
  assert.equal(checks, 1);
  assert.equal((await registerSpecialist("0987654321")).status, 400);
  const registered = await registerSpecialist();
  assert.equal(registered.status, 201);
  const { user } = await registered.json();
  const root = "/api/professional";
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  const upload = (kind) =>
    put(browser, `${root}/documents/${kind}`, { data: jpeg });
  const submit = () => browser.request(`${root}/identity/submit`, {});
  const privatePath = `/api/admin/identity/${user.id}`;
  const portrait = `/api/public/professional-portraits/${user.id}`;
  assert.equal((await submit()).status, 409);
  for (const kind of ["national-card", "birth-certificate", "portrait"])
    assert.equal((await upload(kind)).status, 200);
  assert.equal((await submit()).status, 409);
  assert.equal((await browser.request("/api/workspace")).status, 403);
  assert.equal((await support.request(privatePath)).status, 404);
  assert.equal((await customer.request(portrait)).status, 404);
  const { token, code } = await (
    await browser.request(`${root}/identity/capture`, {})
  ).json();
  const video = Buffer.alloc(1024);
  video.writeUInt32BE(0x1a45dfa3);
  video.write("webm", 15);
  const uploadVideo = (captureToken) =>
    fetch(base + root + "/identity/video", {
      method: "PUT",
      headers: {
        "Content-Type": "video/webm",
        "X-Capture-Token": captureToken,
        Cookie: [...browser.jar]
          .map(([key, value]) => `${key}=${value}`)
          .join("; "),
      },
      body: video,
    });
  assert.equal((await uploadVideo("wrong-token")).status, 409);
  assert.equal((await uploadVideo(token)).status, 200);
  assert.equal((await uploadVideo(token)).status, 409);
  assert.equal(readdirSync(identityMediaDirectory).length, 4);
  const rows = db
    .prepare(
      "SELECT file_key, length(contents) AS inline_bytes FROM specialist_documents WHERE user_id=?",
    )
    .all(user.id);
  assert.ok(rows.every((row) => row.inline_bytes === 0 && row.file_key));
  assert.notDeepEqual(
    readFileSync(join(identityMediaDirectory, rows[0].file_key)),
    video,
  );
  assert.equal((await submit()).status, 200);
  assert.equal((await upload("portrait")).status, 409);
  assert.equal((await customer.request(privatePath + "/video")).status, 403);
  assert.equal((await browser.request("/api/workspace")).status, 403);
  const review = await (await support.request(privatePath)).json();
  assert.equal(review.captureCode, code);
  assert.equal(review.documents.length, 4);
  assert.equal((await admin.request(privatePath)).status, 200);
  const media = await support.request(privatePath + "/video", undefined, {
    Range: "bytes=0-63",
  });
  assert.equal(media.status, 206);
  assert.match(media.headers.get("cache-control"), /no-store/);
  assert.equal(
    (
      await put(support, privatePath, {
        verification: "rejected",
        revision: review.revision,
        note: "تصویر کارت ملی را واضح‌تر کنید.",
      })
    ).status,
    200,
  );
  assert.equal((await browser.request("/api/workspace")).status, 403);
  assert.equal((await upload("national-card")).status, 200);
  assert.equal((await submit()).status, 200);
  assert.equal(
    (
      await put(admin, privatePath, {
        verification: "approved",
        revision: review.revision,
      })
    ).status,
    409,
  );
  const current = await (await admin.request(privatePath)).json();
  assert.equal(
    (
      await put(admin, privatePath, {
        verification: "approved",
        revision: current.revision,
      })
    ).status,
    200,
  );
  assert.equal((await saveSpecialties(browser)).status, 200);
  assert.equal((await customer.request(portrait)).status, 200);
  assert.equal(
    (await customer.request(privatePath + "/national-card")).status,
    403,
  );
  assert.match(
    (await (await browser.request("/api/auth/me")).json()).user.avatarUrl,
    /professional-portraits/,
  );
  assert.match(
    (
      await (
        await customer.request(`/api/workspace/specialists/${user.id}`)
      ).json()
    ).avatarUrl,
    /professional-portraits/,
  );
});

test("registration identity is mandatory and pending specialists cannot access work or quizzes", async (t) => {
  const { client } = await startTestApp(t);
  const browser = client();
  const fields = {
    firstName: "متخصص",
    lastName: "نمونه",
    nationalId: "0000000019",
    phone: "09123456754",
    password: "onboarding-password",
    role: "professional",
  };
  assert.equal(
    (await browser.request("/api/auth/register", { ...fields, nationalId: "" }))
      .status,
    400,
  );
  assert.equal(
    (await browser.request("/api/auth/register", { ...fields, lastName: "" }))
      .status,
    400,
  );
  assert.equal(
    (await browser.request("/api/auth/register", fields)).status,
    201,
  );
  for (const path of ["/api/workspace", "/api/professional/orders"])
    assert.equal((await browser.request(path)).status, 403, path);
  assert.equal(
    (await browser.request("/api/professional/details")).status,
    200,
  );
  assert.equal(
    (
      await put(browser, "/api/professional/profile", {
        city: "تهران",
        specialties: ["plumbing"],
        accepting: true,
      })
    ).status,
    403,
  );
});

async function register(browser, suffix, role) {
  const response = await browser.request("/api/auth/register", {
    name: "Workspace test",
    phone: `091234567${suffix}`,
    role,
    password: "workspace-test-password",
  });
  assert.equal(response.status, 201);
  return (await response.json()).user;
}
const put = (browser, path, body) => browser.request(path, body, {}, "PUT");
test("customers can rename only their own profile", async (t) => {
  const { client, db } = await startTestApp(t);
  const owner = client(),
    other = client(),
    specialist = client();
  const user = await register(owner, "46", "customer");
  const unrelated = await register(other, "47", "customer");
  await register(specialist, "48", "professional");
  const path = "/api/auth/profile";
  assert.equal((await put(client(), path, { name: "مشتری جدید" })).status, 401);
  assert.equal(
    (await put(specialist, path, { name: "متخصص جدید" })).status,
    403,
  );
  assert.equal((await put(owner, path, { name: "  " })).status, 400);
  const response = await put(owner, path, {
    name: " مشتری جدید ",
    id: unrelated.id,
    phone: "09123456700",
  });
  assert.equal(response.status, 200);
  const { user: updated } = await response.json();
  assert.equal(updated.name, "مشتری جدید");
  assert.equal(updated.id, user.id);
  assert.equal(updated.phone, user.phone);
  assert.equal(
    db.prepare("SELECT name FROM users WHERE id=?").get(unrelated.id).name,
    unrelated.name,
  );
});
const saveSpecialties = (browser) =>
  put(browser, "/api/professional/profile", {
    city: "تهران",
    specialties: ["plumbing"],
    accepting: true,
    areas: ["منطقه 1"],
  });

test("both uploaded documents unlock work immediately while identity files stay private", async (t) => {
  const { db, client } = await startTestApp(t, {
    identityKey: randomBytes(32),
  });
  const specialist = client(),
    reviewer = client(),
    visitor = client();
  const pro = await register(specialist, "20", "professional");
  const admin = await register(reviewer, "21", "customer");
  await register(visitor, "22", "customer");
  db.prepare("INSERT INTO site_admins VALUES (?)").run(admin.id);
  assert.deepEqual(
    await (await reviewer.request("/api/admin/identity")).json(),
    [],
  );
  db.prepare("INSERT INTO identity_reviewers VALUES (?)").run(admin.id);
  assert.equal((await saveSpecialties(specialist)).status, 403);
  const details = {
    firstName: "نام",
    lastName: "نمونه",
    bio: "تعمیرکار",
    experience: 8,
    nationalId: "۰۱۲۳۴۵۶۷۹۷",
  };
  const save = (value) => put(specialist, "/api/professional/details", value);
  assert.equal(
    (await save({ ...details, nationalId: "1111111111" })).status,
    400,
  );
  let response = await save(details);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).nationalId, undefined);
  assert.ok(
    !Buffer.from(
      db.prepare("SELECT national_id FROM specialist_details").get()
        .national_id,
    ).includes(Buffer.from("0123456797")),
  );
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBYkAAAAASUVORK5CYII=";
  const upload = (kind, data = png) =>
    put(specialist, `/api/professional/documents/${kind}`, { data });
  assert.equal(
    (await upload("national-card", Buffer.from("<svg/>").toString("base64")))
      .status,
    400,
  );
  assert.equal((await upload("national-card")).status, 200);
  assert.equal((await saveSpecialties(specialist)).status, 403);
  const complete = await upload("birth-certificate");
  assert.equal(complete.status, 200);
  assert.equal((await complete.json()).verification, "received");
  assert.equal((await saveSpecialties(specialist)).status, 200);
  const before = db
    .prepare(
      "SELECT contents FROM specialist_documents WHERE kind='national-card'",
    )
    .get();
  assert.notDeepEqual(Buffer.from(before.contents), Buffer.from(png, "base64"));
  const privatePath = `/api/admin/identity/${pro.id}`;
  assert.equal(
    (await visitor.request(`${privatePath}/national-card`)).status,
    403,
  );
  const document = await reviewer.request(`${privatePath}/national-card`);
  assert.equal(document.status, 200);
  assert.match(document.headers.get("cache-control"), /no-store/);
  assert.equal(
    Buffer.from(await document.arrayBuffer()).toString("base64"),
    png,
  );
  const identity = await (await reviewer.request(privatePath)).json();
  assert.equal(identity.nationalId, "0123456797");
  const approve = (revision) =>
    put(reviewer, privatePath, { verification: "approved", revision });
  assert.equal((await approve(identity.revision)).status, 410);
  assert.equal((await saveSpecialties(specialist)).status, 200);
  assert.equal((await upload("national-card")).status, 200);
  assert.equal((await approve(identity.revision)).status, 410);
  assert.equal((await saveSpecialties(specialist)).status, 200);
  const publicProfile = await (
    await visitor.request(`/api/workspace/specialists/${pro.id}`)
  ).json();
  assert.equal(publicProfile.verified, false);
  assert.deepEqual(publicProfile.completedServices, []);
  assert.deepEqual(publicProfile.rates, []);
  for (const key of ["nationalId", "phone", "documents", "revision"])
    assert.equal(publicProfile[key], undefined);
});

test("requests, live private chat and completed-work reviews are scoped to participants", async (t) => {
  const { client, db, base } = await startTestApp(t);
  const owner = client(),
    stranger = client(),
    specialist = client(),
    other = client();
  await register(owner, "30", "customer");
  await register(stranger, "31", "customer");
  const pro = await register(specialist, "32", "professional");
  const otherUser = await register(other, "33", "professional");
  approveSpecialist(db, pro.id);
  approveSpecialist(db, otherUser.id);
  assert.equal((await saveSpecialties(specialist)).status, 200);
  assert.equal((await saveSpecialties(other)).status, 200);
  const address = await (
    await owner.request("/api/addresses", {
      ...testAddress,
      city: "تهران",
      title: "ولیعصر",
    })
  ).json();
  const otherAddress = await (
    await stranger.request("/api/addresses", {
      ...testAddress,
      city: "تهران",
      title: "ونک",
    })
  ).json();
  const entry = {
    service: "plumbing",
    addressId: address.id,
    district: "منطقه 1",
    title: "لوله‌کشی آشپزخانه",
    description: "اتصال زیر سینک نیاز به بررسی دارد.",
  };
  assert.equal(
    (
      await owner.request("/api/workspace/requests", {
        ...entry,
        addressId: otherAddress.id,
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await owner.request("/api/workspace/requests", {
        ...entry,
        addressId: "",
      })
    ).status,
    400,
  );
  assert.equal(
    (await specialist.request("/api/workspace/requests", entry)).status,
    403,
  );
  assert.equal(
    (
      await owner.request("/api/workspace/requests", {
        ...entry,
        district: "منطقه 99",
      })
    ).status,
    400,
  );
  assert.equal(
    (await owner.request("/api/workspace/requests", { ...entry, district: "" }))
      .status,
    400,
  );
  assert.equal(
    (
      await owner.request("/api/workspace/requests", {
        ...entry,
        images: ["PHN2Zz4="],
      })
    ).status,
    400,
  );
  assert.equal(
    db.prepare("SELECT count(*) AS n FROM work_requests").get().n,
    0,
  );
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  const post = await owner.request("/api/workspace/requests", {
    ...entry,
    images: [jpeg],
  });
  assert.equal(post.status, 201);
  const { id } = await post.json();
  // Older open requests have no district until their owner supplies one.
  db.prepare("DELETE FROM work_request_districts WHERE work=?").run(id);
  const districtPath = `/api/workspace/requests/${id}/district`;
  assert.equal(
    (await put(stranger, districtPath, { district: "منطقه 1" })).status,
    404,
  );
  assert.equal(
    (await put(owner, districtPath, { district: "منطقه 99" })).status,
    400,
  );
  assert.equal(
    (await put(owner, districtPath, { district: "منطقه 1" })).status,
    200,
  );
  assert.equal(
    (await put(owner, districtPath, { district: "منطقه 2" })).status,
    409,
  );
  assert.equal(
    (await (await owner.request("/api/addresses")).json())[0].district,
    "منطقه 1",
  );
  const imageId = (await (await owner.request("/api/workspace")).json())
    .requests[0].images[0].id;
  const imagePath = `/api/workspace/requests/${id}/images/${imageId}`;
  const filteredBoard = async (district) =>
    (
      await specialist.request(
        `/api/workspace?district=${encodeURIComponent(district)}`,
      )
    ).json();
  assert.equal((await filteredBoard("منطقه 2")).requests.length, 0);
  assert.equal((await filteredBoard("منطقه 1")).requests[0].id, id);
  assert.equal((await owner.request(imagePath)).status, 200);
  assert.equal((await specialist.request(imagePath)).status, 200);
  assert.equal((await stranger.request(imagePath)).status, 404);
  assert.equal((await client().request(imagePath)).status, 401);
  assert.equal(
    (await (await owner.request("/api/workspace")).json()).requests[0].address
      .title,
    "ولیعصر",
  );
  assert.equal(
    (
      await owner.request(
        `/api/addresses/${address.id}`,
        { ...testAddress, city: "تهران", title: "گاندی" },
        {},
        "PATCH",
      )
    ).status,
    200,
  );
  assert.equal(
    (await (await owner.request("/api/workspace")).json()).requests[0].address
      .title,
    "ولیعصر",
  );
  const path = `/api/workspace/requests/${id}`;
  db.prepare("UPDATE professional_profiles SET city=? WHERE user_id=?").run(
    "کرج",
    pro.id,
  );
  assert.equal((await specialist.request(imagePath)).status, 200);
  const board = await (await specialist.request("/api/workspace")).json();
  assert.equal(board.requests[0].id, id);
  assert.equal(board.requests[0].customer, undefined);
  assert.equal(board.requests[0].address, undefined);
  const irrelevant = await owner.request("/api/workspace/requests", {
    ...entry,
    service: "washer",
    title: "تعمیر لباسشویی منزل",
  });
  const irrelevantId = (await irrelevant.json()).id;
  assert.equal(
    (await owner.request(`/api/addresses/${address.id}`, {}, {}, "DELETE"))
      .status,
    200,
  );
  assert.equal(
    (await (await owner.request("/api/workspace")).json()).requests.find(
      (w) => w.id === id,
    ).address.title,
    "ولیعصر",
  );
  assert.ok(
    !(await (await specialist.request("/api/workspace")).json()).requests.some(
      (w) => w.id === irrelevantId,
    ),
  );
  assert.equal(
    (
      await specialist.request(
        `/api/workspace/requests/${irrelevantId}/conversation`,
        {},
      )
    ).status,
    409,
  );
  const open = () => specialist.request(`${path}/conversation`, {});
  assert.equal((await open()).status, 402);
  db.prepare(
    "INSERT INTO wallet_payments (id,user_id,amount,status,created_at) VALUES (?,?,?,'paid',?)",
  ).run("test-credit", pro.id, 20000, Date.now());
  db.prepare("INSERT INTO wallet_ledger VALUES (?,?,?,?)").run(
    "test-credit",
    pro.id,
    20000,
    Date.now(),
  );
  const { id: conversation } = await (await open()).json();
  assert.equal((await (await open()).json()).id, conversation);
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM wallet_conversation_charges WHERE user_id=?",
      )
      .get(pro.id).n,
    1,
  );
  assert.equal(
    (await (await specialist.request("/api/professional/wallet")).json())
      .balance,
    10000,
  );
  const chat = `/api/workspace/conversations/${conversation}`;
  assert.equal((await (await specialist.request(chat)).json()).address, null);
  assert.equal((await owner.request(`${chat}/customer-profile`)).status, 403);
  assert.equal((await other.request(`${chat}/customer-profile`)).status, 404);
  const customerProfile = await (
    await specialist.request(`${chat}/customer-profile`)
  ).json();
  assert.deepEqual(Object.keys(customerProfile), ["name", "rating"]);
  assert.deepEqual(customerProfile.rating, { count: 0, average: null });
  assert.equal(
    (await specialist.request(`${chat}/customer-rating`, { rating: 5 })).status,
    404,
  );
  const showcasePath = "/api/workspace/showcase/1";
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  assert.equal((await put(owner, showcasePath, { data: image })).status, 403);
  assert.equal(
    (
      await put(specialist, showcasePath, {
        data: image,
        caption: "Repair example",
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await owner.request(`/api/workspace/specialists/${pro.id}/showcase/1`)
    ).headers.get("content-type"),
    "image/jpeg",
  );
  assert.equal(
    (
      await specialist.request(
        "/api/professional/rates",
        { rates: [{ service: "washer", price: 10000 }] },
        {},
        "PUT",
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await specialist.request(
        "/api/professional/rates",
        { rates: [{ service: "plumbing", price: 10000 }] },
        {},
        "PUT",
      )
    ).status,
    200,
  );
  assert.deepEqual(
    (await (await owner.request(`/api/workspace/specialists/${pro.id}`)).json())
      .rates,
    [{ name: "نصب و تعمیر شیر آلات", price: 10000 }],
  );
  assert.equal((await stranger.request(chat)).status, 404);
  assert.equal((await other.request(chat, { body: "private" })).status, 404);
  const hire = () =>
    put(owner, `${path}/status`, { action: "hire", conversation });
  assert.equal((await hire()).status, 400);
  assert.equal((await put(specialist, chat + "/accept", {})).status, 409);
  assert.equal((await owner.request(chat + "/share-phone", {})).status, 409);
  assert.equal((await stranger.request(chat + "/events")).status, 404);
  const streamLifetime = new AbortController();
  const timeout = setTimeout(() => streamLifetime.abort(), 5000);
  try {
    const responses = await Promise.all(
      [owner, specialist].map((browser) =>
        fetch(base + chat + "/events", {
          headers: {
            Cookie: [...browser.jar]
              .map(([key, value]) => `${key}=${value}`)
              .join("; "),
          },
          signal: streamLifetime.signal,
        }),
      ),
    );
    for (const response of responses) {
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /text\/event-stream/);
    }
    assert.equal(
      (await specialist.request(chat, { body: "فردا می‌توانم بررسی کنم." }))
        .status,
      201,
    );
    await Promise.all(
      responses.map(async (response) => {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let payload = "";
        while (!payload.includes("event: change\ndata: {}\n\n")) {
          const { value, done } = await reader.read();
          assert.equal(done, false);
          payload += decoder.decode(value, { stream: true });
        }
        assert.ok(!payload.includes("فردا"));
      }),
    );
  } finally {
    clearTimeout(timeout);
    streamLifetime.abort();
  }
  assert.equal(
    (await owner.request(chat, { body: "ممنون، هماهنگ می‌کنیم." })).status,
    201,
  );
  assert.equal((await (await owner.request(chat)).json()).messages.length, 2);
  assert.equal((await hire()).status, 409);
  assert.equal((await put(specialist, chat + "/accept", {})).status, 200);
  const disclosed = await (await owner.request(chat)).json();
  assert.equal(disclosed.phoneShared, false);
  assert.ok(
    disclosed.messages.every((message) => message.sharedPhone === null),
  );
  assert.equal((await other.request(chat + "/share-phone", {})).status, 404);
  assert.equal(
    (await specialist.request(chat + "/share-phone", { phone: "09100000000" }))
      .status,
    201,
  );
  const sharedBySpecialist = await (await owner.request(chat)).json();
  assert.equal(sharedBySpecialist.messages.at(-1).sharedPhone, pro.phone);
  assert.equal(sharedBySpecialist.phoneShared, false);
  assert.equal(
    (await specialist.request(chat + "/share-phone", {})).status,
    200,
  );
  assert.equal((await hire()).status, 200);
  assert.equal((await owner.request(chat + "/share-phone", {})).status, 201);
  const requester = (await (await owner.request("/api/auth/me")).json()).user;
  const specialistChat = await (await specialist.request(chat)).json();
  assert.equal(specialistChat.address.title, "ولیعصر");
  assert.equal(specialistChat.phoneShared, true);
  assert.deepEqual(
    specialistChat.messages
      .filter((message) => message.sharedPhone)
      .map((message) => message.sharedPhone),
    [pro.phone, requester.phone],
  );
  assert.equal(
    (await owner.request(`${path}/review`, { rating: 5 })).status,
    400,
  );
  assert.equal(
    (await put(stranger, `${path}/status`, { action: "complete" })).status,
    404,
  );
  assert.equal((await put(other, `${chat}/completion`, {})).status, 404);
  assert.equal(
    (await put(owner, `${path}/status`, { action: "complete" })).status,
    200,
  );
  assert.equal(
    (await specialist.request(chat, { body: "closed" })).status,
    409,
  );
  assert.equal(
    (await owner.request(`${chat}/customer-rating`, { rating: 4 })).status,
    403,
  );
  assert.equal(
    (await other.request(`${chat}/customer-rating`, { rating: 4 })).status,
    404,
  );
  assert.equal(
    (await specialist.request(`${chat}/customer-rating`, { rating: 4 })).status,
    201,
  );
  assert.equal(
    (await specialist.request(`${chat}/customer-rating`, { rating: 5 })).status,
    409,
  );
  const ratedCustomer = await (
    await specialist.request(`${chat}/customer-profile`)
  ).json();
  assert.deepEqual(ratedCustomer.rating, { count: 1, average: 4 });
  assert.equal(
    (await (await owner.request("/api/workspace")).json()).requests[0]
      .customerRating,
    undefined,
  );
  assert.equal(
    (await stranger.request(`${path}/review`, { rating: 1 })).status,
    404,
  );
  assert.equal(
    (
      await owner.request(`${path}/review`, {
        rating: 5,
        comment: "کار انجام شد.",
      })
    ).status,
    201,
  );
  const profileAfterCompletedReview = await (
    await specialist.request(`/api/workspace/specialists/${pro.id}`)
  ).json();
  assert.deepEqual(profileAfterCompletedReview.completedServices, [
    { name: serviceName(entry.service), count: 1 },
  ]);
  assert.equal(
    profileAfterCompletedReview.completedServices.some(({ title }) => title),
    false,
  );
  assert.equal(
    profileAfterCompletedReview.completedServices.some(
      ({ customer, address }) => customer || address,
    ),
    false,
  );
  assert.equal(
    (await owner.request(`${path}/review`, { rating: 2 })).status,
    409,
  );
  const publicProfile = await (
    await owner.request(`/api/workspace/specialists/${pro.id}`)
  ).json();
  assert.equal(publicProfile.average, 5);
  assert.equal(publicProfile.count, 1);
  assert.deepEqual(publicProfile.completedServices, [
    { name: serviceName(entry.service), count: 1 },
  ]);
  const otherProfile = await (
    await owner.request(`/api/workspace/specialists/${otherUser.id}`)
  ).json();
  assert.deepEqual(otherProfile.completedServices, []);
  assert.deepEqual(publicProfile.showcase, [
    { id: "1", caption: "Repair example" },
  ]);
  assert.deepEqual(Object.keys(publicProfile.reviews[0]).sort(), [
    "comment",
    "created",
    "rating",
  ]);
  const secondAddressResponse = await owner.request("/api/addresses", {
    ...testAddress,
    city: "تهران",
    title: "نشانی کار دوم",
  });
  assert.equal(secondAddressResponse.status, 201);
  const secondAddress = await secondAddressResponse.json();
  const secondResponse = await owner.request("/api/workspace/requests", {
    ...entry,
    addressId: secondAddress.id,
    title: "کار دوم با همان متخصص",
  });
  assert.equal(secondResponse.status, 201);
  const second = await secondResponse.json();
  const secondPath = `/api/workspace/requests/${second.id}`;
  const secondConversationResponse = await specialist.request(
    `${secondPath}/conversation`,
    {},
  );
  assert.equal(secondConversationResponse.status, 201);
  const secondConversation = await secondConversationResponse.json();
  const secondChat = `/api/workspace/conversations/${secondConversation.id}`;
  assert.equal(
    (await specialist.request(secondChat, { body: "برای کار دوم آماده‌ام." }))
      .status,
    201,
  );
  assert.equal(
    (await owner.request(secondChat, { body: "زمان کار را هماهنگ کنیم." }))
      .status,
    201,
  );
  assert.equal((await put(specialist, secondChat + "/accept", {})).status, 200);
  assert.equal(
    (
      await put(owner, secondPath + "/status", {
        action: "hire",
        conversation: secondConversation.id,
      })
    ).status,
    200,
  );
  assert.equal(
    (await put(owner, secondPath + "/status", { action: "complete" })).status,
    200,
  );
  assert.equal(
    (await owner.request(secondPath + "/review", { rating: 4 })).status,
    201,
  );
  assert.equal(
    (await owner.request(secondPath + "/review", { rating: 3 })).status,
    409,
  );
  const twiceReviewed = await (
    await owner.request(`/api/workspace/specialists/${pro.id}`)
  ).json();
  assert.equal(twiceReviewed.count, 2);
  assert.equal(twiceReviewed.average, 4.5);
});

test("reviewing a prior booking requires the actual customer, assignment and completion confirmation", async (t) => {
  const { client, db } = await startTestApp(t);
  const owner = client(),
    specialist = client(),
    stranger = client();
  const customer = await register(owner, "40", "customer");
  const pro = await register(specialist, "41", "professional");
  await register(stranger, "42", "customer");
  approveSpecialist(db, pro.id);
  await saveSpecialties(specialist);
  const booking = await owner.request("/api/bookings", {
    ...testAddress,
    service: "plumbing",
    name: customer.name,
    phone: customer.phone,
    city: "تهران",
    date: "2099-01-01",
    address: "نشانی نمونه برای سفارش قبلی",
  });
  assert.equal(booking.status, 201);
  const { id } = await booking.json();
  const path = `/api/workspace/booking-review/${id}`;
  db.prepare("UPDATE order_details SET status='paid' WHERE booking_id=?").run(
    id,
  );
  db.prepare(
    "INSERT INTO order_assignments VALUES (?,?,?,CURRENT_TIMESTAMP,NULL)",
  ).run("test-assignment", id, pro.id);
  assert.equal((await (await owner.request(path)).json()).eligible, false);
  db.prepare("UPDATE bookings SET date='2020-01-01' WHERE id=?").run(id);
  assert.equal(
    (await stranger.request(path, { rating: 4, completed: true })).status,
    404,
  );
  assert.equal((await owner.request(path, { rating: 4 })).status, 400);
  const completed = async () =>
    (await (await owner.request(`/api/workspace/specialists/${pro.id}`)).json())
      .completedServices;
  assert.deepEqual(await completed(), []);
  assert.equal(
    (await owner.request(path, { rating: 4, completed: true })).status,
    201,
  );
  assert.equal(
    (await owner.request(path, { rating: 4, completed: true })).status,
    409,
  );
  assert.deepEqual(await completed(), [
    { name: serviceName("plumbing"), count: 1 },
  ]);
});

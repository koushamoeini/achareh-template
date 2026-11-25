import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  startTestApp,
  testAddress,
  approveSpecialist,
} from "./test-support.js";
import exams from "./specialty-exams.json" with { type: "json" };

test("specialty exams require more than 70 percent and cannot be bypassed through profile saves", async (t) => {
  const { client, db } = await startTestApp(t);
  const specialist = client(),
    other = client(),
    customer = client();
  const pro = await register(specialist, "51", "professional");
  const otherUser = await register(other, "52", "professional");
  approveSpecialist(db, pro.id);
  approveSpecialist(db, otherUser.id);
  await register(customer, "53", "customer");
  for (const [service, exam] of Object.entries(exams)) {
    const path = `/api/professional/exams/${service}`;
    const profile = { city: "تهران", specialties: [service], accepting: true };
    assert.equal(
      (await put(specialist, "/api/professional/profile", profile)).status,
      409,
    );
    assert.equal((await customer.request(path)).status, 403);
    const questions = await (await specialist.request(path)).json();
    assert.equal(questions.questions.length, 10);
    assert.equal(questions.questions[0].answer, undefined);
    const answers = exam.questions.map((q) => q.answer);
    const seven = answers.map((a, i) => (i >= 7 ? (a + 1) % 4 : a));
    const result = await specialist.request(path, {
      version: exam.version,
      answers: seven,
    });
    assert.equal(result.status, 200);
    assert.equal((await result.json()).passed, false);
    assert.equal(
      (await specialist.request(path, { version: exam.version, answers }))
        .status,
      429,
    );
    db.prepare(
      "UPDATE specialty_exam_results SET attempted_at=0 WHERE user_id=?",
    ).run(pro.id);
    const score = await (
      await specialist.request(path, {
        version: exam.version,
        answers: answers.map((a, i) => (i >= 8 ? (a + 1) % 4 : a)),
      })
    ).json();
    assert.equal(score.correct, 8);
    assert.equal(score.passed, true);
    assert.equal(
      (await put(specialist, "/api/professional/profile", profile)).status,
      200,
    );
    assert.equal(
      (await put(other, "/api/professional/profile", profile)).status,
      409,
    );
  }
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
  for (const path of [
    "/api/workspace",
    "/api/professional/exams",
    "/api/professional/orders",
  ])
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
  assert.equal((await reviewer.request("/api/admin/identity")).status, 403);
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
  assert.match(document.headers.get("content-disposition"), /^attachment/);
  assert.equal(document.headers.get("cache-control"), "no-store");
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
  assert.equal(publicProfile.rates, undefined);
  for (const key of ["nationalId", "phone", "documents", "revision"])
    assert.equal(publicProfile[key], undefined);
});

test("requests, private chat and completed-work reviews are scoped to participants", async (t) => {
  const { client, db } = await startTestApp(t);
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
  const entry = {
    service: "plumbing",
    city: "تهران",
    title: "لوله‌کشی آشپزخانه",
    description: "اتصال زیر سینک نیاز به بررسی دارد.",
  };
  assert.equal(
    (await specialist.request("/api/workspace/requests", entry)).status,
    403,
  );
  const post = await owner.request("/api/workspace/requests", entry);
  assert.equal(post.status, 201);
  const { id } = await post.json();
  const path = `/api/workspace/requests/${id}`;
  const board = await (await specialist.request("/api/workspace")).json();
  assert.equal(board.requests[0].id, id);
  assert.equal(board.requests[0].customer, undefined);
  const irrelevant = await owner.request("/api/workspace/requests", {
    ...entry,
    service: "washer",
    title: "تعمیر لباسشویی منزل",
  });
  const irrelevantId = (await irrelevant.json()).id;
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
  const { id: conversation } = await (await open()).json();
  assert.equal((await (await open()).json()).id, conversation);
  const chat = `/api/workspace/conversations/${conversation}`;
  assert.equal((await stranger.request(chat)).status, 404);
  assert.equal((await other.request(chat, { body: "private" })).status, 404);
  const hire = () =>
    put(owner, `${path}/status`, { action: "hire", conversation });
  assert.equal((await hire()).status, 400);
  assert.equal(
    (await specialist.request(chat, { body: "فردا می‌توانم بررسی کنم." }))
      .status,
    201,
  );
  assert.equal(
    (await owner.request(chat, { body: "ممنون، هماهنگ می‌کنیم." })).status,
    201,
  );
  assert.equal((await (await owner.request(chat)).json()).messages.length, 2);
  assert.equal((await hire()).status, 200);
  assert.equal((await (await owner.request(chat)).json()).contacts, null);
  assert.equal((await put(specialist, chat + "/accept", {})).status, 200);
  const contacts = (await (await owner.request(chat)).json()).contacts;
  assert.equal(contacts.professional, pro.phone);
  assert.equal(
    (await (await specialist.request(chat)).json()).contacts.customer,
    contacts.customer,
  );
  assert.equal(
    (await owner.request(`${path}/review`, { rating: 5 })).status,
    400,
  );
  assert.equal(
    (await put(stranger, `${path}/status`, { action: "complete" })).status,
    404,
  );
  assert.equal(
    (await put(owner, `${path}/status`, { action: "complete" })).status,
    409,
  );
  assert.equal((await put(other, `${chat}/completion`, {})).status, 404);
  assert.equal((await put(specialist, `${chat}/completion`, {})).status, 200);
  assert.equal(
    (await put(owner, `${path}/status`, { action: "complete" })).status,
    200,
  );
  assert.equal(
    (await specialist.request(chat, { body: "closed" })).status,
    409,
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
  assert.equal(
    (await owner.request(`${path}/review`, { rating: 2 })).status,
    409,
  );
  const publicProfile = await (
    await owner.request(`/api/workspace/specialists/${pro.id}`)
  ).json();
  assert.equal(publicProfile.average, 5);
  assert.equal(publicProfile.count, 1);
  assert.deepEqual(Object.keys(publicProfile.reviews[0]).sort(), [
    "comment",
    "created",
    "rating",
  ]);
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
  assert.equal(
    (await owner.request(path, { rating: 4, completed: true })).status,
    201,
  );
  assert.equal(
    (await owner.request(path, { rating: 4, completed: true })).status,
    409,
  );
});

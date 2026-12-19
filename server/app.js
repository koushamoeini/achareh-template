import { validDistrict } from "../shared/districts.js";
import { dirname, join } from "node:path";
import express from "express";
import { createRequire } from "node:module";
import { PostgresDatabase } from "./storage/postgres.js";
import {
  randomBytes,
  randomUUID,
  createHash,
  timingSafeEqual,
} from "node:crypto";
import { categories, services, serviceName } from "./catalog/catalog.js";
import { quote, cities, timeSlots } from "./catalog/pricing.js";
import { createZarinpal } from "./payments/zarinpal.js";
import { protect } from "./security.js";
import { installAuth } from "./accounts/auth.js";
import { parseLocation } from "../shared/location.js";
import { installLocation } from "./work/location.js";
import { installProfessional } from "./work/professional.js";
import { installAdvertising } from "./staff/advertising.js";
import { installStaff } from "./staff/staff.js";
import { installAdminUsers } from "./staff/admin-users.js";
import { installAssignments } from "./work/assignments.js";
import { installIdentity } from "./accounts/identity.js";
import { installWorkspace } from "./work/workspace.js";
import { installPublicProfessionals } from "./work/public-professionals.js";
import { installWallet } from "./payments/wallet.js";
import { installDashboard } from "./accounts/dashboard.js";

const digest = (token) => createHash("sha256").update(token).digest("hex");
const require = createRequire(import.meta.url);
const uuid = /^[a-f0-9-]{36}$/;
const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
export function createApp(
  databasePath = ":memory:",
  {
    gateway = createZarinpal(),
    legacyBookingPayments = false,
    baseUrl = "http://127.0.0.1:5173",
    production = false,
    trustedProxy = false,
    smsSandbox = false,
    customerSignupSandbox = false,
    specialistSignupSandbox = false,
    requireSpecialistOnboarding = false,
    nationalMatchProvider,
    identityMediaDirectory = databasePath === ":memory:" ? undefined : join(dirname(databasePath), "private-identity"),
    geocoder,
    catalogOrigin,
    postgres,
    identityKey = databasePath === ":memory:" ? randomBytes(32) : undefined,
  } = {},
) {
  const origin = new URL(baseUrl).origin;
  if (production && !origin.startsWith("https://"))
    throw Error("Production requires an HTTPS APP_BASE_URL.");
  const db = postgres
    ? new PostgresDatabase(postgres)
    : new (require("node:sqlite").DatabaseSync)(databasePath);
  const catalogLabels = new Map();
  async function activeServices() {
    if (!catalogOrigin) return services;
    let response = await fetch(new URL("/api/catalog", catalogOrigin), {
      signal: AbortSignal.timeout(3000),
      redirect: "error",
    });
    if (response.status === 404) response = await fetch(new URL("/api/services", catalogOrigin), {
      signal: AbortSignal.timeout(3000), redirect: "error",
    });
    if (!response.ok) throw new Error("فهرست خدمات در دسترس نیست.");
    const catalog = await response.json();
    for (const service of catalog.services) catalogLabels.set(service.id, service.name);
    return catalog.services;
  }
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, service TEXT, city TEXT, name TEXT, phone TEXT, address TEXT, date TEXT, created_at TEXT);
    CREATE TABLE IF NOT EXISTS order_details (booking_id TEXT PRIMARY KEY REFERENCES bookings(id), token_hash TEXT NOT NULL, slot TEXT NOT NULL, quantity INTEGER NOT NULL, coupon TEXT, subtotal INTEGER, discount INTEGER, total INTEGER, deposit INTEGER, status TEXT NOT NULL DEFAULT 'awaiting_payment');
    CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, booking_id TEXT REFERENCES bookings(id), authority TEXT UNIQUE, amount INTEGER NOT NULL, status TEXT NOT NULL, ref_id TEXT, created_at INTEGER NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS one_open_payment ON payments(booking_id) WHERE status IN ('requesting','pending');`);
  db.exec(`CREATE TABLE IF NOT EXISTS browser_sessions (hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS browser_orders (session_hash TEXT REFERENCES browser_sessions(hash), booking_id TEXT REFERENCES bookings(id), PRIMARY KEY(session_hash,booking_id));`);
  db.exec(`CREATE TABLE IF NOT EXISTS order_locations (booking_id TEXT PRIMARY KEY REFERENCES bookings(id),latitude REAL NOT NULL,longitude REAL NOT NULL,street TEXT NOT NULL,plaque TEXT NOT NULL,unit TEXT NOT NULL,postal_code TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS saved_addresses (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),title TEXT NOT NULL,city TEXT NOT NULL,latitude REAL NOT NULL,longitude REAL NOT NULL,street TEXT NOT NULL,plaque TEXT NOT NULL,unit TEXT NOT NULL,postal_code TEXT NOT NULL);`);
  const app = express();
  protect(app, { origin, production, trustedProxy });
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  const parseJson = express.json({ limit: "12kb" });
  app.use((req, res, next) =>
    (req.method === "PUT" &&
      (/^\/api\/professional\/documents\/[^/]+\/?$/i.test(req.path) ||
        /^\/api\/workspace\/showcase\/(avatar|[1-6])\/?$/i.test(req.path))) ||
    (req.method === "POST" && req.path === "/api/workspace/requests")
      ? next()
      : parseJson(req, res, next),
  );
  const cookieName = production
    ? "__Host-khaneyar_session"
    : "khaneyar_session";
  function sessionHash(req) {
    const cookie = req
      .get("Cookie")
      ?.split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(cookieName + "="))
      ?.slice(cookieName.length + 1);
    if (!cookie || !/^\w{64}$/.test(cookie)) return null;
    const hash = digest(cookie);
    return (
      db
        .prepare(
          "SELECT hash FROM browser_sessions WHERE hash=? AND expires_at>?",
        )
        .get(hash, Date.now())?.hash || null
    );
  }
  let identity;
  const auth = installAuth(app, db, {
    customerSignupSandbox,
    specialistSignupSandbox,
    requireSpecialistOnboarding,
    nationalMatchProvider,
    portraitUrl: (id) => identity?.portraitUrl(id),
    identityAvailable:
      Buffer.isBuffer(identityKey) && identityKey.length === 32,
    registerIdentity: (id, values) => identity.register(id, values),
    production,
    smsSandbox:
      smsSandbox &&
      !trustedProxy &&
      ["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname),
    claimGuestOrders: (req, userId) => {
      const hash = sessionHash(req);
      if (!hash) return;
      db.prepare(
        "INSERT OR IGNORE INTO user_orders (booking_id,user_id) SELECT booking_id,? FROM browser_orders WHERE session_hash=?",
      ).run(userId, hash);
      db.prepare(
        "DELETE FROM browser_orders WHERE session_hash=? AND booking_id IN (SELECT booking_id FROM user_orders WHERE user_id=?)",
      ).run(hash, userId);
    },
  });
  const orderQuery = `SELECT b.*, d.slot,d.quantity,d.coupon,d.subtotal,d.discount,d.total,d.deposit,d.status,d.token_hash FROM bookings b JOIN order_details d ON b.id=d.booking_id WHERE b.id=?`;
  app.use("/api", (req, res, next) => {
    const user = auth.session(req);
    if (
      user && auth.isStaff(user.id) &&
      !/^\/(?:admin|staff)(?:\/|$)/.test(req.path) &&
      !((["/services", "/site-notice"].includes(req.path) || req.path.startsWith("/public/professional-portraits/")) && req.method === "GET")
    )
      return res.status(403).json({ error: "این حساب فقط برای پنل کارکنان است." });
    if (
      user?.role === "professional" &&
      (/^\/professional\/(orders|wallet|rates)/.test(req.path) ||
        (req.path === "/professional/profile" && req.method === "PUT") ||
        req.path.startsWith("/workspace")) &&
      !identity.ready(user.id)
    )
      return res.status(403).json({
        error: "ابتدا پروندهٔ احراز هویت را تکمیل کنید و منتظر تأیید مدارک بمانید.",
      });
    next();
  });
  installLocation(app, db, auth, { geocoder });
  identity = installIdentity(app, db, auth, identityKey, {
    shahkarSandbox: specialistSignupSandbox,
    mediaDirectory: identityMediaDirectory,
  });
  installProfessional(app, db, auth, activeServices, identity);
  installAdvertising(app, db, auth);
  installAssignments(app, db, auth);
  installWorkspace(app, db, auth, activeServices, (id) => catalogLabels.get(id) || serviceName(id), identity);
  installPublicProfessionals(app, db, auth, identity);
  installStaff(app, db, auth);
  installWallet(app, db, auth, { gateway, origin });
  installAdminUsers(app, db, auth, (id) => catalogLabels.get(id) || serviceName(id));
  installDashboard(app, db, auth, identity);
  function authorize(req, res, next) {
    const user = auth.session(req);
    if (user?.role === "professional")
      return res
        .status(403)
        .json({ error: "سفارش‌های مشتری در پنل متخصص در دسترس نیست." });
    if (!uuid.test(req.params.id))
      return res.status(404).json({ error: "سفارش پیدا نشد." });
    const row = db.prepare(orderQuery).get(req.params.id);
    const owner = db
      .prepare("SELECT user_id FROM user_orders WHERE booking_id=?")
      .get(req.params.id);
    if (owner) {
      if (!row || !user || owner.user_id !== user.id)
        return res
          .status(404)
          .json({ error: "سفارش پیدا نشد یا دسترسی ندارید." });
      req.order = row;
      return next();
    }
    const token = req.get("Authorization")?.replace(/^Bearer /, "");
    const session = sessionHash(req),
      ownsSession =
        session &&
        db
          .prepare(
            "SELECT booking_id FROM browser_orders WHERE session_hash=? AND booking_id=?",
          )
          .get(session, req.params.id);
    const ownsToken =
      row &&
      Date.parse(row.created_at) > Date.now() - 30 * 86400000 &&
      typeof token === "string" &&
      /^[a-f0-9]{64}$/.test(token) &&
      timingSafeEqual(
        Buffer.from(digest(token), "hex"),
        Buffer.from(row.token_hash, "hex"),
      );
    if (!row || (!ownsToken && !ownsSession))
      return res
        .status(404)
        .json({ error: "سفارش پیدا نشد یا دسترسی ندارید." });
    req.order = row;
    next();
  }
  function publicOrder(row) {
    const { token_hash, ...order } = row;
    const payment = db
      .prepare(
        "SELECT status,ref_id,amount,authority FROM payments WHERE booking_id=? ORDER BY CASE WHEN status='paid' THEN 0 ELSE 1 END, created_at DESC LIMIT 1",
      )
      .get(row.id);
    return {
      ...order,
      serviceName: serviceName(row.service),
      remaining: row.total - row.deposit,
      payment: payment || null,
      location:
        db
          .prepare(
            "SELECT latitude,longitude,street,plaque,unit,postal_code AS postalCode FROM order_locations WHERE booking_id=?",
          )
          .get(row.id) || null,
    };
  }
  app.get("/api/services", (req, res) =>
    res.json({ categories, services, cities, timeSlots }),
  );
  app.get("/api/orders", (req, res) => {
    const account = auth.session(req);
    if (account?.role === "professional")
      return res
        .status(403)
        .json({ error: "سفارش‌های مشتری در پنل متخصص در دسترس نیست." });
    if (account) {
      const owned = db
        .prepare(
          "SELECT booking_id FROM user_orders WHERE user_id=? ORDER BY rowid DESC",
        )
        .all(account.id);
      return res.json(
        owned.map((x) => publicOrder(db.prepare(orderQuery).get(x.booking_id))),
      );
    }
    const session = sessionHash(req);
    if (!session) return res.json([]);
    const ids = db
      .prepare(
        "SELECT booking_id FROM browser_orders WHERE session_hash=? AND booking_id NOT IN (SELECT booking_id FROM user_orders) ORDER BY rowid DESC",
      )
      .all(session);
    res.json(
      ids.map((x) => publicOrder(db.prepare(orderQuery).get(x.booking_id))),
    );
  });
  app.post("/api/session/logout", (req, res) => {
    const hash = sessionHash(req);
    if (hash) {
      db.prepare("UPDATE browser_sessions SET expires_at=0 WHERE hash=?").run(
        hash,
      );
      db.prepare(
        "UPDATE order_details SET token_hash=? WHERE booking_id IN (SELECT booking_id FROM browser_orders WHERE session_hash=?)",
      ).run(digest(randomBytes(32).toString("hex")), hash);
    }
    res.clearCookie(cookieName, {
      path: "/",
      httpOnly: true,
      secure: production,
      sameSite: "lax",
    });
    res.json({ ok: true });
  });
  app.post("/api/quote", (req, res) => {
    try {
      res.json(quote(req.body));
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });
  app.get("/api/addresses", auth.customer, (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT id,title,city,latitude,longitude,street,plaque,unit,postal_code AS postalCode,(SELECT district FROM user_address_districts WHERE address_id=saved_addresses.id) AS district FROM saved_addresses WHERE user_id=? ORDER BY rowid DESC",
        )
        .all(req.user.id),
    ),
  );
  app.post("/api/addresses", auth.customer, (req, res) => {
    let address;
    try {
      address = parseLocation(req.body);
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
    if (!cities.includes(address.city))
      return res.status(400).json({ error: "ثبت نشانی فقط در تهران امکان‌پذیر است." });
    if (req.body.district && !validDistrict(address.city, req.body.district))
      return res.status(400).json({ error: "منطقه شهر را بررسی کنید." });
    const count = db
      .prepare("SELECT COUNT(*) AS n FROM saved_addresses WHERE user_id=?")
      .get(req.user.id).n;
    if (count >= 10)
      return res.status(400).json({
        error:
          "حداکثر ۱۰ نشانی قابل ذخیره است. یکی از نشانی‌های قبلی را حذف کنید.",
      });
    const title =
        typeof req.body.title === "string"
          ? req.body.title.trim().slice(0, 40)
          : "نشانی من",
      id = randomUUID();
    db.prepare("INSERT INTO saved_addresses VALUES (?,?,?,?,?,?,?,?,?,?)").run(
      id,
      req.user.id,
      title || "نشانی من",
      address.city,
      address.latitude,
      address.longitude,
      address.street,
      address.plaque,
      address.unit,
      address.postalCode,
    );
    if (req.body.district)
      db.prepare("INSERT INTO user_address_districts VALUES (?,?)").run(
        id,
        req.body.district,
      );
    res
      .status(201)
      .json({ id, title, ...address, district: req.body.district || null });
  });
  app.delete("/api/addresses/:id", auth.customer, (req, res) => {
    const result = db
      .prepare("DELETE FROM saved_addresses WHERE id=? AND user_id=?")
      .run(req.params.id, req.user.id);
    if (!result.changes)
      return res.status(404).json({ error: "نشانی پیدا نشد." });
    res.json({ ok: true });
  });
  app.post("/api/bookings", auth.customer, (req, res) => {
    const {
      service,
      city,
      name,
      phone,
      address,
      date,
      slot = timeSlots[0],
    } = req.body ?? {};
    let location;
    try {
      location = parseLocation(req.body);
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
    let pricing;
    try {
      pricing = quote(req.body);
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
    if (
      !cities.includes(city) ||
      typeof name !== "string" ||
      name.trim().length < 3 ||
      name.length > 100 ||
      typeof phone !== "string" ||
      !/^09\d{9}$/.test(phone) ||
      typeof address !== "string" ||
      address.trim().length < 10 ||
      address.length > 500 ||
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date < today() ||
      !timeSlots.includes(slot)
    )
      return res
        .status(400)
        .json({ error: "نام، موبایل، نشانی و زمان مراجعه را بررسی کنید." });
    const id = randomUUID(),
      token = randomBytes(32).toString("hex");
    db.exec("BEGIN");
    try {
      db.prepare("INSERT INTO bookings VALUES (?,?,?,?,?,?,?,?)").run(
        id,
        service,
        city,
        name.trim(),
        phone,
        address.trim(),
        date,
        new Date().toISOString(),
      );
      db.prepare(
        "INSERT INTO order_details (booking_id,token_hash,slot,quantity,coupon,subtotal,discount,total,deposit) VALUES (?,?,?,?,?,?,?,?,?)",
      ).run(
        id,
        digest(token),
        slot,
        pricing.quantity,
        pricing.coupon,
        pricing.subtotal,
        pricing.discount,
        pricing.total,
        pricing.deposit,
      );
      db.prepare("INSERT INTO user_orders VALUES (?,?)").run(id, req.user.id);
      db.prepare("INSERT INTO order_locations VALUES (?,?,?,?,?,?,?)").run(
        id,
        location.latitude,
        location.longitude,
        location.street,
        location.plaque,
        location.unit,
        location.postalCode,
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.status(201).json({ id, status: "awaiting_payment", ...pricing });
  });
  app.get("/api/bookings/:id", authorize, (req, res) =>
    res.json(publicOrder(req.order)),
  );
  app.post("/api/bookings/:id/claim", auth.customer, authorize, (req, res) => {
    db.prepare("INSERT OR IGNORE INTO user_orders VALUES (?,?)").run(
      req.order.id,
      req.user.id,
    );
    res.json({ ok: true });
  });
  app.post("/api/bookings/:id/cancel", authorize, (req, res) => {
    const active = db
      .prepare(
        "SELECT id FROM payments WHERE booking_id=? AND status IN ('requesting','pending','paid')",
      )
      .get(req.order.id);
    if (req.order.status === "paid" || active)
      return res.status(409).json({
        error:
          "ابتدا از درگاه پرداخت بازگردید. سفارش پرداخت‌شده از این بخش لغو نمی‌شود.",
      });
    db.prepare(
      "UPDATE order_details SET status='cancelled' WHERE booking_id=?",
    ).run(req.order.id);
    res.json({ status: "cancelled" });
  });
  app.post(
    "/api/bookings/:id/payments",
    auth.customer,
    authorize,
    async (req, res) => {
      if (!legacyBookingPayments)
        return res.status(410).json({ error: "پرداخت برای حساب مشتری فعال نیست." });
      const owner = db
        .prepare("SELECT user_id FROM user_orders WHERE booking_id=?")
        .get(req.order.id);
      if (!owner)
        return res
          .status(409)
          .json({ error: "ابتدا سفارش قدیمی را به حساب خود اضافه کنید." });
      const order = req.order;
      if (order.status !== "awaiting_payment")
        return res.status(409).json({ error: "این سفارش قابل پرداخت نیست." });
      db.prepare(
        "UPDATE payments SET status='failed' WHERE booking_id=? AND status='requesting' AND created_at<?",
      ).run(order.id, Date.now() - 60000);
      const existing = db
        .prepare(
          "SELECT * FROM payments WHERE booking_id=? AND status IN ('requesting','pending')",
        )
        .get(order.id);
      if (existing?.status === "pending")
        return res.json({
          url: `https://sandbox.zarinpal.com/pg/StartPay/${existing.authority}`,
        });
      if (existing)
        return res
          .status(409)
          .json({ error: "در حال اتصال به درگاه هستیم. چند لحظه صبر کنید." });
      const paymentId = randomUUID();
      db.prepare(
        "INSERT INTO payments (id,booking_id,amount,status,created_at) VALUES (?,?,?,?,?)",
      ).run(paymentId, order.id, order.deposit, "requesting", Date.now());
      try {
        const result = await gateway.request({
          amountToman: order.deposit,
          callbackUrl: `${origin}/api/payments/callback`,
          description: `رزرو آزمایشی همه فن حریف ${order.id}`,
        });
        db.prepare(
          "UPDATE payments SET authority=?,status='pending' WHERE id=?",
        ).run(result.authority, paymentId);
        res.json({ url: result.url });
      } catch (e) {
        db.prepare("UPDATE payments SET status='failed' WHERE id=?").run(
          paymentId,
        );
        res.status(502).json({
          error:
            "اتصال به سندباکس زرین‌پال برقرار نشد. سفارش شما محفوظ است؛ دوباره تلاش کنید.",
        });
      }
    },
  );
  app.get("/api/payments/callback", async (req, res) => {
    const authority = req.query.Authority;
    if (
      typeof authority !== "string" ||
      !/^S[a-zA-Z0-9]{20,60}$/.test(authority)
    )
      return res.redirect(`${origin}/payment-result?state=invalid`);
    const payment = db
      .prepare("SELECT * FROM payments WHERE authority=?")
      .get(authority);
    if (!payment) return res.redirect(`${origin}/payment-result?state=invalid`);
    const redirect = (state) =>
      res.redirect(
        `${origin}/payment-result?order=${payment.booking_id}&state=${state}`,
      );
    if (payment.status === "paid") return redirect("paid");
    if (req.query.Status !== "OK") {
      db.prepare(
        "UPDATE payments SET status='cancelled' WHERE id=? AND status='pending'",
      ).run(payment.id);
      return redirect("cancelled");
    }
    try {
      const result = await gateway.verify({
        authority,
        amountToman: payment.amount,
      });
      if (!result.paid) {
        db.prepare(
          "UPDATE payments SET status='failed' WHERE id=? AND status!='paid'",
        ).run(payment.id);
        return redirect("failed");
      }
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("UPDATE payments SET status='paid',ref_id=? WHERE id=?").run(
          result.refId,
          payment.id,
        );
        db.prepare(
          "UPDATE order_details SET status='paid' WHERE booking_id=?",
        ).run(payment.booking_id);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      return redirect("paid");
    } catch (e) {
      return redirect("unverified");
    }
  });
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "مسیر پیدا نشد." }),
  );
  app.use((err, req, res, next) =>
    res
      .status(
        err.type === "entity.parse.failed"
          ? 400
          : err.type === "entity.too.large"
            ? 413
            : 500,
      )
      .json({ error: "درخواست قابل پردازش نیست. دوباره تلاش کنید." }),
  );
  return { app, db };
}

import express from "express";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { categories, services } from "./catalog.js";
import { quote, cities, timeSlots } from "./pricing.js";
import { createZarinpal } from "./zarinpal.js";

const digest = (token) => createHash("sha256").update(token).digest("hex");
const uuid = /^[a-f0-9-]{36}$/;
const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
export function createApp(
  databasePath = ":memory:",
  { gateway = createZarinpal(), baseUrl = "http://127.0.0.1:5173" } = {},
) {
  const origin = new URL(baseUrl).origin;
  const db = new DatabaseSync(databasePath);
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, service TEXT, city TEXT, name TEXT, phone TEXT, address TEXT, date TEXT, created_at TEXT);
    CREATE TABLE IF NOT EXISTS order_details (booking_id TEXT PRIMARY KEY REFERENCES bookings(id), token_hash TEXT NOT NULL, slot TEXT NOT NULL, quantity INTEGER NOT NULL, coupon TEXT, subtotal INTEGER, discount INTEGER, total INTEGER, deposit INTEGER, status TEXT NOT NULL DEFAULT 'awaiting_payment');
    CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, booking_id TEXT REFERENCES bookings(id), authority TEXT UNIQUE, amount INTEGER NOT NULL, status TEXT NOT NULL, ref_id TEXT, created_at INTEGER NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS one_open_payment ON payments(booking_id) WHERE status IN ('requesting','pending');`);
  const app = express();
  app.disable("x-powered-by");
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "12kb" }));
  const attempts = new Map();
  app.use("/api", (req, res, next) => {
    if (req.method === "GET") return next();
    const key = req.ip,
      now = Date.now();
    if (attempts.size > 1000)
      for (const [ip, entry] of attempts)
        if (now > entry.until) attempts.delete(ip);
    const entry = attempts.get(key);
    if (!entry || now > entry.until)
      attempts.set(key, { count: 1, until: now + 60000 });
    else if (++entry.count > 40)
      return res.status(429).json({
        error: "درخواست‌های زیادی ثبت شده است. یک دقیقه دیگر تلاش کنید.",
      });
    next();
  });
  const orderQuery = `SELECT b.*, d.slot,d.quantity,d.coupon,d.subtotal,d.discount,d.total,d.deposit,d.status,d.token_hash FROM bookings b JOIN order_details d ON b.id=d.booking_id WHERE b.id=?`;
  function authorize(req, res, next) {
    if (!uuid.test(req.params.id))
      return res.status(404).json({ error: "سفارش پیدا نشد." });
    const row = db.prepare(orderQuery).get(req.params.id);
    const token = req.get("Authorization")?.replace(/^Bearer /, "");
    if (!row || !token || digest(token) !== row.token_hash)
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
      serviceName: services.find((s) => s.id === row.service)?.name,
      remaining: row.total - row.deposit,
      payment: payment || null,
    };
  }
  app.get("/api/services", (req, res) =>
    res.json({ categories, services, cities, timeSlots }),
  );
  app.post("/api/quote", (req, res) => {
    try {
      res.json(quote(req.body));
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });
  app.post("/api/bookings", (req, res) => {
    const {
      service,
      city,
      name,
      phone,
      address,
      date,
      slot = timeSlots[0],
    } = req.body ?? {};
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
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.status(201).json({ id, token, status: "awaiting_payment", ...pricing });
  });
  app.get("/api/bookings/:id", authorize, (req, res) =>
    res.json(publicOrder(req.order)),
  );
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
  app.post("/api/bookings/:id/payments", authorize, async (req, res) => {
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
        description: `رزرو آزمایشی خانه‌یار ${order.id}`,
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
  });
  app.get("/api/payments/callback", async (req, res) => {
    const authority = req.query.Authority;
    if (
      typeof authority !== "string" ||
      !/^S[a-zA-Z0-9]{20,60}$/.test(authority)
    )
      return res.redirect(`${origin}/#/payment-result?state=invalid`);
    const payment = db
      .prepare("SELECT * FROM payments WHERE authority=?")
      .get(authority);
    if (!payment)
      return res.redirect(`${origin}/#/payment-result?state=invalid`);
    const redirect = (state) =>
      res.redirect(
        `${origin}/#/payment-result?order=${payment.booking_id}&state=${state}`,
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
      .status(err.type === "entity.parse.failed" ? 400 : 500)
      .json({ error: "درخواست قابل پردازش نیست. دوباره تلاش کنید." }),
  );
  return { app, db };
}

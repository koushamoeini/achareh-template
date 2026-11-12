import express from "express";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { categories, services } from "./catalog.js";
export function createApp(databasePath = ":memory:") {
  const db = new DatabaseSync(databasePath);
  db.exec(
    "CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY, service TEXT, city TEXT, name TEXT, phone TEXT, address TEXT, date TEXT, created_at TEXT)",
  );
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "12kb" }));
  app.get("/api/services", (req, res) => res.json({ categories, services }));
  app.post("/api/bookings", (req, res) => {
    const { service, city, name, phone, address, date } = req.body ?? {};
    if (
      !services.some((s) => s.id === service) ||
      !["تهران", "کرج", "اصفهان", "شیراز", "مشهد"].includes(city) ||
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
      date < new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" })
    )
      return res
        .status(400)
        .json({ error: "لطفاً اطلاعات درخواست را به‌درستی وارد کنید." });
    const id = randomUUID();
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
    res.status(201).json({ id, status: "registered" });
  });
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "مسیر پیدا نشد." }),
  );
  app.use((err, req, res, next) =>
    res.status(400).json({ error: "درخواست قابل پردازش نیست." }),
  );
  return { app, db };
}

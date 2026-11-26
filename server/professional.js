import { services } from "./catalog.js";
import { cities } from "./pricing.js";

const knownServices = new Set(services.map((service) => service.id));

export function installProfessional(app, db, auth) {
  db.exec(`CREATE TABLE IF NOT EXISTS professional_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id),
    city TEXT NOT NULL,
    specialties TEXT NOT NULL,
    accepting INTEGER NOT NULL CHECK(accepting IN (0,1))
  )`);
  const read = db.prepare(
    "SELECT city,specialties,accepting FROM professional_profiles WHERE user_id=?",
  );
  const save =
    db.prepare(`INSERT INTO professional_profiles (user_id,city,specialties,accepting)
    VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
    city=excluded.city,specialties=excluded.specialties,accepting=excluded.accepting`);
  app.get("/api/professional/profile", auth.professional, (req, res) => {
    const row = read.get(req.user.id);
    res.json({
      profile: row
        ? {
            city: row.city,
            specialties: JSON.parse(row.specialties),
            accepting: !!row.accepting,
          }
        : null,
      verification:
        db
          .prepare(
            "SELECT 'received' AS verification FROM specialist_details WHERE user_id=? AND national_id IS NOT NULL AND (SELECT COUNT(*) FROM specialist_documents WHERE user_id=?)=2",
          )
          .get(req.user.id, req.user.id)?.verification || "incomplete",
    });
  });
  app.put("/api/professional/profile", auth.professional, (req, res) => {
    const { city, specialties, accepting } = req.body ?? {};
    const existing = read.get(req.user.id);
    const previous = existing ? JSON.parse(existing.specialties) : [];
    if (
      !cities.includes(city) ||
      !Array.isArray(specialties) ||
      specialties.length < 1 ||
      specialties.length > 20 ||
      new Set(specialties).size !== specialties.length ||
      !specialties.every(
        (id) => knownServices.has(id) || previous.includes(id),
      ) ||
      typeof accepting !== "boolean"
    ) {
      return res
        .status(400)
        .json({ error: "شهر و یک تا ۲۰ تخصص معتبر انتخاب کنید." });
    }
    save.run(req.user.id, city, JSON.stringify(specialties), Number(accepting));
    res.json({ profile: { city, specialties, accepting } });
  });
  app.get("/api/professional/rates", auth.professional, (req, res) => {
    res.json(
      db
        .prepare("SELECT service,price FROM specialist_rates WHERE user_id=?")
        .all(req.user.id),
    );
  });
  app.put("/api/professional/rates", auth.professional, (req, res) => {
    const { rates } = req.body ?? {};
    const saved = read.get(req.user.id);
    const specialties = saved ? JSON.parse(saved.specialties) : [];
    if (
      !Array.isArray(rates) ||
      rates.length > 20 ||
      new Set(rates.map((r) => r?.service)).size !== rates.length ||
      !rates.every(
        (r) =>
          specialties.includes(r?.service) &&
          Number.isSafeInteger(r.price) &&
          r.price >= 1000 &&
          r.price <= 1000000000,
      )
    )
      return res
        .status(400)
        .json({ error: "تعرفه‌های تخصص‌های ثبت‌شده را بررسی کنید." });
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("DELETE FROM specialist_rates WHERE user_id=?").run(
        req.user.id,
      );
      const add = db.prepare("INSERT INTO specialist_rates VALUES (?,?,?)");
      for (const r of rates) add.run(req.user.id, r.service, r.price);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    res.json({ ok: true });
  });
}

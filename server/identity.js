import express from "express";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { latinDigits } from "../shared/location.js";

const files = ["national-card", "birth-certificate"];
const limit = 650_000;
const error = (res, status, message) =>
  res.status(status).json({ error: message });
const nationalIdValid = (id) => {
  if (!/^\d{10}$/.test(id) || /^(\d)\1{9}$/.test(id)) return false;
  const mod =
    [...id.slice(0, 9)].reduce((sum, n, i) => sum + Number(n) * (10 - i), 0) %
    11;
  return Number(id[9]) === (mod < 2 ? mod : 11 - mod);
};

export function installIdentity(app, db, auth, key) {
  db.exec(`CREATE TABLE IF NOT EXISTS specialist_details (
    user_id TEXT PRIMARY KEY REFERENCES users(id), first_name TEXT NOT NULL,
    last_name TEXT NOT NULL, bio TEXT NOT NULL, experience INTEGER NOT NULL,
    national_id BLOB, review_state TEXT NOT NULL DEFAULT 'pending'
  );
  CREATE TABLE IF NOT EXISTS specialist_documents (
    user_id TEXT NOT NULL REFERENCES specialist_details(user_id), kind TEXT NOT NULL,
    mime TEXT NOT NULL, contents BLOB NOT NULL, PRIMARY KEY(user_id,kind)
  );
  CREATE TABLE IF NOT EXISTS specialist_rates (
    user_id TEXT NOT NULL REFERENCES professional_profiles(user_id),
    service TEXT NOT NULL, price INTEGER NOT NULL, PRIMARY KEY(user_id,service)
  );`);
  const read = db.prepare("SELECT * FROM specialist_details WHERE user_id=?");
  const documentList = db.prepare(
    "SELECT kind FROM specialist_documents WHERE user_id=? ORDER BY kind",
  );
  const rateList = db.prepare(
    "SELECT service,price FROM specialist_rates WHERE user_id=? ORDER BY service",
  );
  const documentContent = db.prepare(
    "SELECT contents FROM specialist_documents WHERE user_id=? ORDER BY kind",
  );
  const available = Buffer.isBuffer(key) && key.length === 32;
  function seal(value, context) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(context));
    const ciphertext = Buffer.concat([cipher.update(value), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
  }
  function unseal(value, context) {
    const blob = Buffer.from(value);
    const cipher = createDecipheriv("aes-256-gcm", key, blob.subarray(0, 12));
    cipher.setAAD(Buffer.from(context));
    cipher.setAuthTag(blob.subarray(12, 28));
    return Buffer.concat([cipher.update(blob.subarray(28)), cipher.final()]);
  }
  function details(id) {
    const row = read.get(id);
    const documents = documentList.all(id).map(({ kind }) => kind);
    return {
      firstName: row?.first_name || "",
      lastName: row?.last_name || "",
      bio: row?.bio || "",
      experience: row?.experience || 0,
      hasNationalId: Boolean(row?.national_id),
      documents,
      verification:
        row?.national_id && documents.length === 2
          ? row.review_state
          : "incomplete",
      uploadsAvailable: available,
      rates: rateList.all(id),
    };
  }
  function revision(id, row) {
    const hash = createHash("sha256")
      .update(JSON.stringify([id, row.first_name, row.last_name]))
      .update(row.national_id);
    for (const { contents } of documentContent.all(id)) hash.update(contents);
    return hash.digest("hex");
  }
  app.get("/api/professional/details", auth.professional, (req, res) =>
    res.json(details(req.user.id)),
  );
  app.put("/api/professional/details", auth.professional, (req, res) => {
    const {
      firstName,
      lastName,
      bio,
      experience,
      nationalId = "",
    } = req.body ?? {};
    if (
      [firstName, lastName].some(
        (n) =>
          typeof n !== "string" || n.trim().length < 2 || n.trim().length > 60,
      ) ||
      typeof bio !== "string" ||
      bio.trim().length > 1200 ||
      !Number.isInteger(experience) ||
      experience < 0 ||
      experience > 80 ||
      typeof nationalId !== "string" ||
      (nationalId && !nationalIdValid(latinDigits(nationalId.trim())))
    )
      return error(res, 400, "اطلاعات پروفایل یا کد ملی معتبر نیست.");
    if (nationalId && !available)
      return error(res, 503, "ثبت اطلاعات هویتی هنوز فعال نشده است.");
    const id = req.user.id;
    const old = read.get(id);
    const encrypted = nationalId
      ? seal(latinDigits(nationalId.trim()), `${id}:identity`)
      : (old?.national_id ?? null);
    const changed =
      nationalId ||
      (old &&
        (old.first_name !== firstName.trim() ||
          old.last_name !== lastName.trim()));
    db.prepare(
      `INSERT INTO specialist_details VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET first_name=excluded.first_name,last_name=excluded.last_name,
      bio=excluded.bio,experience=excluded.experience,national_id=excluded.national_id,review_state=excluded.review_state`,
    ).run(
      id,
      firstName.trim(),
      lastName.trim(),
      bio.trim(),
      experience,
      encrypted,
      changed ? "pending" : old?.review_state || "pending",
    );
    res.json(details(id));
  });
  app.put(
    "/api/professional/documents/:kind",
    auth.professional,
    express.json({ limit: "900kb" }),
    (req, res) => {
      const { kind } = req.params;
      const id = req.user.id;
      if (!available)
        return error(res, 503, "بارگذاری مدارک هنوز فعال نشده است.");
      if (!files.includes(kind) || !read.get(id)?.national_id)
        return error(res, 400, "ابتدا کد ملی را در پروفایل ذخیره کنید.");
      const { data } = req.body ?? {};
      if (typeof data !== "string" || data.length > Math.ceil(limit / 3) * 4)
        return error(res, 400, "حجم تصویر باید کمتر از ۶۵۰ کیلوبایت باشد.");
      const bytes = Buffer.from(data, "base64");
      const hex = bytes.subarray(0, 8).toString("hex");
      const mime =
        hex === "89504e470d0a1a0a" &&
        bytes.subarray(-12).toString("hex") === "0000000049454e44ae426082"
          ? "image/png"
          : hex.startsWith("ffd8ff") &&
              bytes.subarray(-2).toString("hex") === "ffd9"
            ? "image/jpeg"
            : null;
      if (!mime || bytes.length > limit || bytes.toString("base64") !== data)
        return error(res, 400, "تنها تصویر معتبر JPG یا PNG پذیرفته می‌شود.");
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare(
          "INSERT INTO specialist_documents VALUES (?,?,?,?) ON CONFLICT(user_id,kind) DO UPDATE SET mime=excluded.mime,contents=excluded.contents",
        ).run(id, kind, mime, seal(bytes, `${id}:${kind}`));
        db.prepare(
          "UPDATE specialist_details SET review_state='pending' WHERE user_id=?",
        ).run(id);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      res.json(details(id));
    },
  );
  app.get("/api/admin/identity", auth.identityReviewer, (_req, res) => {
    res.json(
      db
        .prepare(
          `SELECT user_id AS id,first_name AS firstName,last_name AS lastName,review_state AS verification
      FROM specialist_details s WHERE national_id IS NOT NULL
      AND (SELECT COUNT(*) FROM specialist_documents d WHERE d.user_id=s.user_id)=2
      ORDER BY CASE review_state WHEN 'pending' THEN 0 ELSE 1 END,user_id LIMIT 100`,
        )
        .all(),
    );
  });
  app.get(
    "/api/admin/identity/:id/:kind",
    auth.identityReviewer,
    (req, res) => {
      if (!available) return error(res, 503, "دسترسی به مدارک فعال نیست.");
      const { id, kind } = req.params;
      const row = db
        .prepare(
          "SELECT mime,contents FROM specialist_documents WHERE user_id=? AND kind=?",
        )
        .get(id, kind);
      if (!row) return error(res, 404, "مدرک پیدا نشد.");
      res
        .type(row.mime)
        .attachment(`document.${row.mime === "image/png" ? "png" : "jpg"}`)
        .send(unseal(row.contents, `${id}:${kind}`));
    },
  );
  app.get("/api/admin/identity/:id", auth.identityReviewer, (req, res) => {
    const row = read.get(req.params.id);
    if (!available || !row?.national_id)
      return error(res, 404, "اطلاعات هویتی در دسترس نیست.");
    res.json({
      nationalId: unseal(
        row.national_id,
        `${req.params.id}:identity`,
      ).toString(),
      revision: revision(req.params.id, row),
    });
  });
  app.put("/api/admin/identity/:id", auth.identityReviewer, (req, res) => {
    const verification = req.body?.verification;
    if (
      !available ||
      !["approved", "rejected"].includes(verification) ||
      details(req.params.id).verification === "incomplete"
    )
      return error(res, 400, "مدارک یا نتیجه بررسی معتبر نیست.");
    if (req.body.revision !== revision(req.params.id, read.get(req.params.id)))
      return error(
        res,
        409,
        "مدارک تغییر کرده‌اند. پرونده را دوباره باز کنید.",
      );
    db.prepare(
      "UPDATE specialist_details SET review_state=? WHERE user_id=?",
    ).run(verification, req.params.id);
    res.json({ verification });
  });
  app.put("/api/professional/rates", auth.professional, (req, res) => {
    const { service, price } = req.body ?? {};
    const id = req.user.id;
    const profile = db
      .prepare("SELECT specialties FROM professional_profiles WHERE user_id=?")
      .get(id);
    if (
      typeof service !== "string" ||
      !profile ||
      !JSON.parse(profile.specialties).includes(service) ||
      (price !== null &&
        (!Number.isSafeInteger(price) || price < 1 || price > 1_000_000_000))
    )
      return error(res, 400, "تخصص و تعرفه معتبر وارد کنید.");
    if (price === null)
      db.prepare(
        "DELETE FROM specialist_rates WHERE user_id=? AND service=?",
      ).run(id, service);
    else
      db.prepare(
        "INSERT INTO specialist_rates VALUES (?,?,?) ON CONFLICT(user_id,service) DO UPDATE SET price=excluded.price",
      ).run(id, service, price);
    res.json(rateList.all(id));
  });
}

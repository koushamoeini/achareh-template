import express from "express";
import { rateLimit } from "express-rate-limit";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
} from "node:crypto";
import { latinDigits } from "../../shared/location.js";
import { identityFiles, videoType } from "./identity-files.js";

const files = ["national-card", "birth-certificate"];
const requiredFiles = [...files, "portrait", "video"];
const limit = 650_000;
const error = (res, status, message) =>
  res.status(status).json({ error: message });
import { nationalIdValid } from "../../shared/national-id.js";

export function installIdentity(
  app,
  db,
  auth,
  key,
  { shahkarSandbox = false, mediaDirectory } = {},
) {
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
  const addColumn = (table, name, definition) => {
    if (
      !db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .some((column) => column.name === name)
    )
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  };
  addColumn("specialist_details", "onboarding", "INTEGER NOT NULL DEFAULT 0");
  addColumn("specialist_details", "review_note", "TEXT");
  addColumn("specialist_details", "reviewed_by", "TEXT");
  addColumn("specialist_details", "reviewed_at", "TEXT");
  addColumn("specialist_details", "submission_key", "TEXT");
  addColumn("specialist_documents", "file_key", "TEXT");
  addColumn("specialist_documents", "capture_code", "TEXT");
  db.exec(`CREATE TABLE IF NOT EXISTS specialist_captures (
    user_id TEXT PRIMARY KEY REFERENCES specialist_details(user_id), token TEXT NOT NULL,
    code TEXT NOT NULL, expires INTEGER NOT NULL
  )`);
  const media = identityFiles(mediaDirectory);
  const read = db.prepare("SELECT * FROM specialist_details WHERE user_id=?");
  const documentList = db.prepare(
    "SELECT kind FROM specialist_documents WHERE user_id=? ORDER BY kind",
  );
  const documentContent = db.prepare(
    "SELECT kind,file_key,contents FROM specialist_documents WHERE user_id=? ORDER BY kind",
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
      verification: verification(id, row, documents),
      needsReview: Boolean(row?.onboarding),
      reviewNote: row?.review_note || "",
      avatarUrl: portraitUrl(id),
      uploadsAvailable: available,
      shahkarSandbox,
    };
  }
  function verification(id, row = read.get(id), documents) {
    if (!row?.national_id) return "incomplete";
    if (row.onboarding)
      return ["approved", "submitted", "rejected"].includes(row.review_state)
        ? row.review_state
        : "incomplete";
    const kinds = documents || documentList.all(id).map(({ kind }) => kind);
    return files.every((kind) => kinds.includes(kind))
      ? "received"
      : "incomplete";
  }
  const document = db.prepare(
    "SELECT mime,contents,file_key,capture_code FROM specialist_documents WHERE user_id=? AND kind=?",
  );
  const captureFor = db.prepare("SELECT token,code,expires FROM specialist_captures WHERE user_id=?");
  function validCapture(req) {
    const id = req.user.id;
    const capture = captureFor.get(id);
    return available && canEdit(read.get(id)) && capture?.expires >= Date.now() &&
      capture.token === req.get("X-Capture-Token") ? capture : null;
  }
  const recordingLimit = rateLimit({
    windowMs: 15 * 60_000,
    limit: 12,
    keyGenerator: (req) => req.user.id,
    message: { error: "تعداد تلاش‌های ضبط زیاد است. کمی بعد دوباره تلاش کنید." },
  });
  const canEdit = (row) =>
    row?.national_id &&
    (!row.onboarding || !["submitted", "approved"].includes(row.review_state));
  function store(id, kind, mime, bytes, code = null) {
    const old = document.get(id, kind)?.file_key;
    const fileKey = media.put(seal(bytes, `${id}:${kind}`));
    try {
      db.prepare(
        `INSERT INTO specialist_documents (user_id,kind,mime,contents,file_key,capture_code)
      VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,kind) DO UPDATE SET
      mime=excluded.mime,contents=excluded.contents,file_key=excluded.file_key,capture_code=excluded.capture_code`,
      ).run(id, kind, mime, Buffer.alloc(0), fileKey, code);
    } catch (failure) {
      media.remove(fileKey);
      throw failure;
    }
    media.remove(old);
  }
  function sendMedia(req, res, id, kind, row) {
    const bytes = unseal(
      row.file_key ? media.get(row.file_key) : row.contents,
      `${id}:${kind}`,
    );
    res.type(row.mime);
    const range = req.range(bytes.length, { combine: true });
    if (
      row.mime.startsWith("video/") &&
      range?.type === "bytes" &&
      range.length === 1
    ) {
      const [{ start, end }] = range;
      return res
        .status(206)
        .set("Content-Range", `bytes ${start}-${end}/${bytes.length}`)
        .set("Accept-Ranges", "bytes")
        .send(bytes.subarray(start, end + 1));
    }
    return res.send(bytes);
  }
  function revision(id, row) {
    const hash = createHash("sha256")
      .update(JSON.stringify([id, row.first_name, row.last_name, row.submission_key]))
      .update(row.national_id);
    for (const { file_key, contents } of documentContent.all(id))
      hash.update(file_key || contents);
    return hash.digest("hex");
  }
  app.get("/api/professional/details", auth.professional, (req, res) =>
    res.json(details(req.user.id)),
  );
  if (shahkarSandbox) {
    app.post(
      "/api/professional/shahkar-sandbox",
      auth.professional,
      (req, res) => {
        if (!available) return error(res, 503, "بررسی هویت در دسترس نیست.");
        const { id, phone } = req.user;
        const nationalId = latinDigits(req.body?.nationalId).trim();
        // The demo identity is paired with the signed-in account's mobile number.
        if (!/^09\d{9}$/.test(phone) || !/^\d{10}$/.test(nationalId))
          return error(
            res,
            400,
            "کد ملی با شماره موبایل در سندباکس مطابقت ندارد.",
          );
        const result = db
          .prepare(
            "UPDATE specialist_details SET national_id=? WHERE user_id=? AND national_id IS NULL",
          )
          .run(seal(nationalId, `${id}:identity`), id);
        if (!result.changes) return error(res, 409, "کد ملی قبلاً ثبت شده است.");
        res.json(details(id));
      },
    );
  }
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
    if (nationalId && shahkarSandbox)
      return error(res, 400, "کد ملی را در بخش مدارک تأیید کنید.");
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
    if (old?.onboarding && changed)
      return error(
        res,
        409,
        "برای تغییر نام یا اطلاعات هویتی با پشتیبانی تماس بگیرید.",
      );
    db.prepare(
      `INSERT INTO specialist_details (user_id,first_name,last_name,bio,experience,national_id,review_state) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET first_name=excluded.first_name,last_name=excluded.last_name,
      bio=excluded.bio,experience=excluded.experience,national_id=excluded.national_id,review_state=excluded.review_state`,
    ).run(
      id,
      firstName.trim(),
      lastName.trim(),
      bio.trim(),
      experience,
      encrypted,
      old?.onboarding
        ? old.review_state
        : changed
          ? "pending"
          : old?.review_state || "pending",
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
      const state = read.get(id);
      if (![...files, "portrait"].includes(kind) || !state?.national_id)
        return error(res, 400, "ابتدا کد ملی را تأیید کنید.");
      if (!canEdit(state))
        return error(res, 409, "مدارک این پرونده در حال حاضر قابل تغییر نیست.");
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
      store(id, kind, mime, bytes);
      res.json(details(id));
    },
  );
  app.post(
    "/api/professional/identity/capture",
    auth.professional,
    recordingLimit,
    (req, res) => {
      const id = req.user.id;
      if (!available || !canEdit(read.get(id)))
        return error(res, 409, "امکان ضبط برای این پرونده وجود ندارد.");
      const token = randomUUID();
      const code = String(randomInt(1000, 10000));
      db.prepare(
        `INSERT INTO specialist_captures VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
      token=excluded.token,code=excluded.code,expires=excluded.expires`,
      ).run(id, token, code, Date.now() + 5 * 60_000);
      res.json({ token, code });
    },
  );
  app.put(
    "/api/professional/identity/video",
    auth.professional,
    (req, res, next) => validCapture(req) ? next()
      : error(res, 409, "زمان این ضبط تمام شده است. ویدئو را دوباره ضبط کنید."),
    express.raw({
      type: ["video/webm", "video/mp4"],
      limit: "5mb",
      inflate: false,
    }),
    (req, res) => {
      const id = req.user.id;
      const capture = validCapture(req);
      if (!capture)
        return error(
          res,
          409,
          "زمان این ضبط تمام شده است. ویدئو را دوباره ضبط کنید.",
        );
      const mime = videoType(req.body);
      if (!mime || !req.is(mime))
        return error(res, 400, "ویدئوی ضبط‌شده معتبر نیست.");
      store(id, "video", mime, req.body, capture.code);
      db.prepare("DELETE FROM specialist_captures WHERE user_id=?").run(id);
      res.json(details(id));
    },
  );
  app.post(
    "/api/professional/identity/submit",
    auth.professional,
    (req, res) => {
      const id = req.user.id;
      const kinds = new Set(documentList.all(id).map(({ kind }) => kind));
      if (
        !available ||
        !canEdit(read.get(id)) ||
        !requiredFiles.every((kind) => kinds.has(kind))
      )
        return error(res, 409, "ابتدا هر چهار مدرک را تکمیل کنید.");
      db.prepare(
        "UPDATE specialist_details SET onboarding=1,review_state='submitted',review_note=NULL,submission_key=? WHERE user_id=?",
      ).run(randomUUID(), id);
      res.json(details(id));
    },
  );
  app.use("/api/admin/identity", (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  app.get("/api/admin/identity", auth.support, (req, res) => {
    res.json(
      db
        .prepare(
          `SELECT user_id AS id,first_name AS firstName,last_name AS lastName,review_state AS verification
      FROM specialist_details s WHERE national_id IS NOT NULL AND (
        (onboarding=1 AND review_state IN ('submitted','approved','rejected'))
        OR (? AND onboarding=0 AND (SELECT COUNT(*) FROM specialist_documents d WHERE d.user_id=s.user_id)=2)
      )
      ORDER BY CASE review_state WHEN 'submitted' THEN 0 WHEN 'pending' THEN 0 ELSE 1 END,user_id LIMIT 100`,
        )
        .all(Number(auth.canReviewIdentity(req.user.id))),
    );
  });
  app.get("/api/admin/identity/:id/:kind", auth.support, (req, res) => {
    if (!available) return error(res, 503, "دسترسی به مدارک فعال نیست.");
    const { id, kind } = req.params;
      const identity = reviewable(id, req.user.id);
      if (!identity || (!identity.onboarding && !files.includes(kind)))
      return error(res, 404, "پرونده در دسترس نیست.");
    const row = document.get(id, kind);
    if (!row) return error(res, 404, "مدرک پیدا نشد.");
    sendMedia(req, res, id, kind, row);
  });
  function reviewable(id, staffId) {
    const row = read.get(id);
    if (!row) return null;
    return (
      row.onboarding
        ? ["submitted", "approved", "rejected"].includes(row.review_state)
        : auth.canReviewIdentity(staffId)
    )
      ? row
      : null;
  }
  app.get("/api/admin/identity/:id", auth.support, (req, res) => {
    const id = req.params.id;
    const row = reviewable(id, req.user.id);
    if (!available || !row?.national_id)
      return error(res, 404, "اطلاعات هویتی در دسترس نیست.");
    res.json({
      nationalId: unseal(row.national_id, `${id}:identity`).toString(),
      revision: revision(id, row),
      documents: documentList.all(id).map(({ kind }) => kind)
        .filter((kind) => row.onboarding || files.includes(kind)),
      captureCode: row.onboarding ? document.get(id, "video")?.capture_code : null,
      reviewNote: row.review_note,
      reviewedAt: row.reviewed_at,
    });
  });
  app.put("/api/admin/identity/:id", auth.support, (req, res) => {
    const id = req.params.id;
    const row = reviewable(id, req.user.id);
    if (!row) return error(res, 404, "پرونده در دسترس نیست.");
    if (!row.onboarding)
      return error(
        res,
        410,
        "برای این حساب، ابتدا پروندهٔ جدید باید ارسال شود.",
      );
    const { verification, revision: reviewedRevision, note } = req.body ?? {};
    if (
      !["approved", "rejected"].includes(verification) ||
      (verification === "rejected" &&
        (typeof note !== "string" || !note.trim() || note.length > 500))
    )
      return error(
        res,
        400,
        "نتیجهٔ بررسی و در صورت رد پرونده، دلیل را وارد کنید.",
      );
    if (
      row.review_state !== "submitted" ||
      reviewedRevision !== revision(id, row)
    )
      return error(res, 409, "پرونده تغییر کرده یا قبلاً بررسی شده است.");
    const saved = db.prepare(
      `UPDATE specialist_details SET review_state=?,review_note=?,reviewed_by=?,reviewed_at=?
       WHERE user_id=? AND review_state='submitted' AND submission_key IS ?`,
    ).run(
      verification,
      verification === "rejected" ? note.trim() : null,
      req.user.id,
      new Date().toISOString(),
      id,
      row.submission_key,
    );
    if (!saved.changes) return error(res, 409, "پرونده تغییر کرده یا قبلاً بررسی شده است.");
    res.json({ verification });
  });
  const portraitUrl = (id) => {
    if (read.get(id)?.review_state !== "approved") return null;
    const row = document.get(id, "portrait");
    return row?.file_key ? `/api/public/professional-portraits/${id}` : null;
  };
  app.get("/api/public/professional-portraits/:id", (req, res) => {
    const id = req.params.id;
    if (!available || !portraitUrl(id))
      return error(res, 404, "تصویر پروفایل پیدا نشد.");
    res.set("Cache-Control", "public, max-age=300");
    sendMedia(req, res, id, "portrait", document.get(id, "portrait"));
  });
  return {
    ready: (id) => ["received", "approved"].includes(verification(id)),
    verification,
    portraitUrl,
    register: (id, { firstName, lastName, nationalId, onboarding }) => {
      if (!available) throw new Error("Identity encryption key unavailable.");
      db.prepare(
        "INSERT INTO specialist_details (user_id,first_name,last_name,bio,experience,national_id,review_state,onboarding) VALUES (?,?,?,?,?,?,?,?)",
      ).run(
        id,
        firstName,
        lastName,
        "",
        0,
        nationalId ? seal(nationalId, `${id}:identity`) : null,
        "pending",
        Number(Boolean(onboarding)),
      );
    },
  };
}

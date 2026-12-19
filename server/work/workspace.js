import { serviceCity } from "../../shared/location.js";
import { validDistrict } from "../../shared/districts.js";
import express from "express";
import { randomUUID } from "node:crypto";
import { cities } from "../catalog/pricing.js";
import { createConversationEvents } from "./conversation-events.js";

const fail = (res, status, error) => res.status(status).json({ error });
const missing = (res) => fail(res, 404, "درخواست یا گفتگو پیدا نشد.");
const text = (value, min, max) =>
  typeof value === "string" &&
  value.trim().length >= min &&
  value.trim().length <= max;
const now = () => new Date().toISOString();
const activeStates = [
  "open",
  "awaiting_acceptance",
  "hired",
  "awaiting_confirmation",
];

export function installWorkspace(
  app,
  db,
  auth,
  activeServices,
  serviceName,
  identity,
) {
  db.exec(`CREATE TABLE IF NOT EXISTS work_requests (
    id TEXT PRIMARY KEY, customer TEXT NOT NULL REFERENCES users(id), service TEXT NOT NULL,
    title TEXT NOT NULL, description TEXT NOT NULL, city TEXT NOT NULL, created TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open', selected TEXT
  );
  CREATE TABLE IF NOT EXISTS work_request_images (
    id TEXT PRIMARY KEY, work TEXT NOT NULL REFERENCES work_requests(id),
    mime TEXT NOT NULL, contents BLOB NOT NULL
  );
  CREATE INDEX IF NOT EXISTS workspace_request_images ON work_request_images(work);
  CREATE TABLE IF NOT EXISTS work_request_districts (work TEXT PRIMARY KEY REFERENCES work_requests(id),district TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS work_conversations (
    id TEXT PRIMARY KEY, work TEXT NOT NULL REFERENCES work_requests(id),
    professional TEXT NOT NULL REFERENCES professional_profiles(user_id), created TEXT NOT NULL,
    UNIQUE(work,professional)
  );
  CREATE TABLE IF NOT EXISTS work_messages (
    id INTEGER PRIMARY KEY, thread TEXT NOT NULL REFERENCES work_conversations(id),
    sender TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL, created TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS workspace_messages ON work_messages(thread,id);
  CREATE TABLE IF NOT EXISTS work_phone_shares (
    thread TEXT NOT NULL REFERENCES work_conversations(id),
    sender TEXT NOT NULL REFERENCES users(id),
    message INTEGER NOT NULL UNIQUE REFERENCES work_messages(id),
    phone TEXT NOT NULL,
    PRIMARY KEY(thread,sender)
  );
  CREATE INDEX IF NOT EXISTS workspace_customers ON work_requests(customer,created);
  CREATE TABLE IF NOT EXISTS work_request_addresses (
    work TEXT PRIMARY KEY REFERENCES work_requests(id), title TEXT NOT NULL, city TEXT NOT NULL,
    latitude REAL NOT NULL, longitude REAL NOT NULL, street TEXT NOT NULL,
    plaque TEXT NOT NULL, unit TEXT NOT NULL, postal_code TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS workspace_specialists ON work_conversations(professional,created);
  CREATE TABLE IF NOT EXISTS work_reviews (
    work TEXT PRIMARY KEY REFERENCES work_requests(id), professional TEXT NOT NULL REFERENCES users(id),
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), comment TEXT NOT NULL, created TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS workspace_reviews ON work_reviews(professional,created);
  CREATE TABLE IF NOT EXISTS wallet_conversation_charges (
    conversation_id TEXT PRIMARY KEY REFERENCES work_conversations(id),
    user_id TEXT NOT NULL REFERENCES users(id), amount INTEGER NOT NULL CHECK(amount>0), created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS booking_reviews (
    booking TEXT PRIMARY KEY REFERENCES bookings(id), professional TEXT NOT NULL REFERENCES users(id),
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), comment TEXT NOT NULL, created TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS booking_reviews_specialist ON booking_reviews(professional,created);`);
  if (
    !db
      .prepare("PRAGMA table_info(work_conversations)")
      .all()
      .some((c) => c.name === "accepted")
  )
    db.exec(
      "ALTER TABLE work_conversations ADD COLUMN accepted INTEGER NOT NULL DEFAULT 0",
    );
  const request = db.prepare("SELECT * FROM work_requests WHERE id=?");
  const thread =
    db.prepare(`SELECT t.id,t.work,t.professional,t.accepted,w.customer,w.title,w.status,w.selected
    FROM work_conversations t JOIN work_requests w ON w.id=t.work
    WHERE t.id=? AND (? IN (t.professional,w.customer))`);
  const conversationList =
    db.prepare(`SELECT t.id,t.work,t.professional,w.title,w.status,w.selected,
    CASE WHEN t.professional=? THEN c.name ELSE COALESCE(s.first_name || ' ' || s.last_name,p.name) END AS partner
    FROM work_conversations t JOIN work_requests w ON w.id=t.work
    JOIN users c ON c.id=w.customer JOIN users p ON p.id=t.professional
    LEFT JOIN specialist_details s ON s.user_id=p.id
    WHERE ? IN (t.professional,w.customer)
    ORDER BY COALESCE((SELECT m.created FROM work_messages m WHERE m.thread=t.id ORDER BY m.id DESC LIMIT 1),t.created) DESC LIMIT 100`);
  const feed =
    db.prepare(`SELECT w.id,w.service,w.title,w.description,w.city,w.created,w.status,w.selected,
    (SELECT district FROM work_request_districts d WHERE d.work=w.id) AS district,
    (SELECT rating FROM work_reviews v WHERE v.work=w.id) AS rating
    FROM work_requests w WHERE w.customer=? ORDER BY w.created DESC LIMIT 100`);
  const board =
    db.prepare(`SELECT id,service,title,description,city,created,status, (SELECT district FROM work_request_districts d WHERE d.work=work_requests.id) AS district FROM work_requests
    WHERE status='open' AND (? IS NULL OR id=?) AND city=?
    AND EXISTS (SELECT 1 FROM professional_profiles p, json_each(p.specialties) s
      WHERE p.user_id=? AND s.value=work_requests.service)
    AND (? IS NULL OR EXISTS (SELECT 1 FROM work_request_districts d
      WHERE d.work=work_requests.id AND d.district=?)) ORDER BY created DESC LIMIT 100`);
  const history =
    db.prepare(`SELECT w.id,w.service,w.title,w.city,w.created,w.status
    FROM work_requests w LEFT JOIN work_conversations c ON c.id=w.selected AND c.work=w.id
    WHERE (?='customer' AND w.customer=? AND w.status IN ('completed','closed'))
       OR (?='professional' AND c.professional=? AND w.status='completed')
    ORDER BY w.created DESC LIMIT 100`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS customer_work_ratings (
      work TEXT PRIMARY KEY REFERENCES work_requests(id),
      customer TEXT NOT NULL REFERENCES users(id),
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5)
    );
    CREATE INDEX IF NOT EXISTS customer_work_ratings_owner ON customer_work_ratings(customer);
    CREATE TABLE IF NOT EXISTS specialist_showcase (
      user_id TEXT NOT NULL REFERENCES users(id), id TEXT NOT NULL,
      caption TEXT NOT NULL, image BLOB NOT NULL, PRIMARY KEY(user_id,id)
    );
  `);
  const customerRating = db.prepare(
    "SELECT COUNT(*) AS count, AVG(rating) AS average FROM customer_work_ratings WHERE customer=?",
  );
  const ownerForRequest = db.prepare(
    "SELECT customer FROM work_requests WHERE id=?",
  );
  const showcase = db.prepare(
    "SELECT id,caption FROM specialist_showcase WHERE user_id=? ORDER BY rowid",
  );
  // A legacy booking is confirmed complete only when the customer reviews it.
  const completedServices = db.prepare(`
    SELECT service, COUNT(*) AS count FROM (
      SELECT w.service FROM work_conversations c
      JOIN work_requests w ON w.id=c.work AND w.selected=c.id
      WHERE c.professional=? AND w.status='completed'
      UNION ALL
      SELECT b.service FROM booking_reviews r JOIN bookings b ON b.id=r.booking
      WHERE r.professional=?
    ) GROUP BY service ORDER BY count DESC, service`);
  const withService = (w) => ({
    ...w,
    serviceName: serviceName(w.service) || w.service,
    images: db
      .prepare("SELECT id FROM work_request_images WHERE work=? ORDER BY rowid")
      .all(w.id),
  });
  const reviewData = (body) =>
    Number.isInteger(body?.rating) &&
    body.rating >= 1 &&
    body.rating <= 5 &&
    text(body.comment ?? "", 0, 1200);
  const customerRole = auth.customer;
  const signedIn = (req, res, next) => {
    req.user = auth.session(req);
    if (!req.user) return fail(res, 401, "وارد حساب کاربری شوید.");
    next();
  };
  app.get("/api/workspace", signedIn, (req, res) => {
    const { id, role } = req.user;
    if (req.query.view === "history")
      return res.json({
        requests: history.all(role, id, role, id).map((w) => ({
          ...w,
          serviceName: serviceName(w.service) || w.service,
        })),
      });
    if (req.query.view === "conversations")
      return res.json({ threads: conversationList.all(id, id) });
    const district = validDistrict(serviceCity, req.query.district)
      ? req.query.district
      : null;
    const requestId =
      typeof req.query.request === "string" ? req.query.request : null;
    res.json({
      requests: (role === "customer"
        ? feed.all(id)
        : board.all(requestId, requestId, serviceCity, id, district, district)
      ).map((w) => ({
        ...withService(w),
        ...(role === "customer"
          ? {
              address:
                db
                  .prepare(
                    "SELECT title,city,latitude,longitude,street,plaque,unit,postal_code AS postalCode FROM work_request_addresses WHERE work=?",
                  )
                  .get(w.id) || null,
            }
          : {
              customerRating: customerRating.get(
                ownerForRequest.get(w.id).customer,
              ),
            }),
      })),
      threads: conversationList.all(id, id),
    });
  });
  app.get(
    "/api/workspace/requests/:id/images/:imageId",
    signedIn,
    (req, res) => {
      const w = request.get(req.params.id);
      if (!w) return missing(res);
      const eligible =
        req.user.role === "customer"
          ? w.customer === req.user.id
          : !!db
              .prepare(
                `SELECT 1 FROM work_conversations WHERE work=? AND professional=?`,
              )
              .get(w.id, req.user.id) ||
            (w.status === "open" &&
              w.city === serviceCity &&
              !!db
                .prepare(
                  `SELECT 1 FROM professional_profiles p,json_each(p.specialties) s WHERE p.user_id=? AND s.value=?`,
                )
                .get(req.user.id, w.service));
      if (!eligible) return missing(res);
      const image = db
        .prepare(
          "SELECT mime,contents FROM work_request_images WHERE id=? AND work=?",
        )
        .get(req.params.imageId, w.id);
      if (!image) return missing(res);
      res
        .set("Content-Type", image.mime)
        .set("X-Content-Type-Options", "nosniff")
        .send(image.contents);
    },
  );
  app.post(
    "/api/workspace/requests",
    customerRole,
    express.json({ limit: "2mb" }),
    async (req, res) => {
      const {
        service,
        title,
        description,
        addressId,
        images = [],
      } = req.body ?? {};
      const district = req.body?.district;
      try {
        if (!(await activeServices()).some(({ id }) => id === service))
          return fail(res, 400, "خدمت انتخاب‌شده در دسترس نیست.");
      } catch {
        return fail(res, 503, "فهرست خدمات در دسترس نیست.");
      }
      if (!Array.isArray(images) || images.length > 3)
        return fail(res, 400, "حداکثر سه تصویر مجاز است.");
      const imageBuffers = [];
      for (const image of images) {
        if (
          typeof image !== "string" ||
          image.length > 253332 ||
          !/^[A-Za-z0-9+/]+={0,2}$/.test(image)
        )
          return fail(res, 400, "تصویر نامعتبر است.");
        const bytes = Buffer.from(image, "base64");
        if (
          bytes.length > 189999 ||
          bytes.toString("base64") !== image ||
          bytes.length < 4 ||
          bytes[0] !== 0xff ||
          bytes[1] !== 0xd8 ||
          bytes[bytes.length - 2] !== 0xff ||
          bytes[bytes.length - 1] !== 0xd9
        )
          return fail(res, 400, "تصویر نامعتبر است.");
        imageBuffers.push(bytes);
      }
      const address =
        typeof addressId === "string"
          ? db
              .prepare(
                "SELECT title,city,latitude,longitude,street,plaque,unit,postal_code FROM saved_addresses WHERE id=? AND user_id=?",
              )
              .get(addressId, req.user.id)
          : null;
      if (
        !address ||
        !cities.includes(address.city) ||
        !validDistrict(address.city, district) ||
        !text(title, 4, 100) ||
        !text(description, 10, 1500)
      )
        return fail(
          res,
          400,
          "عنوان، شرح، خدمت و نشانی ذخیره‌شده را بررسی کنید.",
        );
      const count = db
        .prepare(
          "SELECT COUNT(*) AS n FROM work_requests WHERE customer=? AND status IN ('open','awaiting_acceptance','hired','awaiting_confirmation')",
        )
        .get(req.user.id).n;
      if (count >= 10)
        return fail(res, 409, "ابتدا یکی از درخواست‌های فعال را ببندید.");
      const id = randomUUID();
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare(
          "INSERT INTO work_requests (id,customer,service,title,description,city,created) VALUES (?,?,?,?,?,?,?)",
        ).run(
          id,
          req.user.id,
          service,
          title.trim(),
          description.trim(),
          address.city,
          now(),
        );
        db.prepare(
          "INSERT INTO work_request_addresses VALUES (?,?,?,?,?,?,?,?,?)",
        ).run(
          id,
          address.title,
          address.city,
          address.latitude,
          address.longitude,
          address.street,
          address.plaque,
          address.unit,
          address.postal_code,
        );
        db.prepare("INSERT INTO work_request_districts VALUES (?,?)").run(
          id,
          district,
        );
        db.prepare(
          "INSERT INTO user_address_districts VALUES (?,?) ON CONFLICT(address_id) DO UPDATE SET district=excluded.district",
        ).run(addressId, district);
        const addImage = db.prepare(
          "INSERT INTO work_request_images (id,work,mime,contents) VALUES (?,?,?,?)",
        );
        for (const bytes of imageBuffers)
          addImage.run(randomUUID(), id, "image/jpeg", bytes);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      res.status(201).json({ id });
    },
  );
  app.put("/api/workspace/requests/:id/district", customerRole, (req, res) => {
    const work = request.get(req.params.id);
    if (!work || work.customer !== req.user.id) return missing(res);
    if (
      work.status !== "open" ||
      db
        .prepare("SELECT 1 FROM work_request_districts WHERE work=?")
        .get(work.id)
    )
      return fail(res, 409, "منطقه این درخواست قابل تغییر نیست.");
    if (!validDistrict(work.city, req.body?.district))
      return fail(res, 400, "منطقه شهر را بررسی کنید.");
    db.prepare("INSERT INTO work_request_districts VALUES (?,?)").run(
      work.id,
      req.body.district,
    );
    res.json({ ok: true });
  });
  app.post(
    "/api/workspace/requests/:id/conversation",
    auth.professional,
    (req, res) => {
      const w = request.get(req.params.id);
      if (!w) return missing(res);
      const find = db.prepare(
        "SELECT id FROM work_conversations WHERE work=? AND professional=?",
      );
      const existing = find.get(w.id, req.user.id);
      if (existing) return res.json(existing);
      if (w.status !== "open") return missing(res);
      db.exec("BEGIN IMMEDIATE");
      try {
        const already = find.get(w.id, req.user.id);
        if (already) {
          db.exec("COMMIT");
          return res.json(already);
        }
        if (
          w.city !== serviceCity ||
          !db
            .prepare(
              "SELECT 1 FROM professional_profiles p,json_each(p.specialties) s WHERE p.user_id=? AND s.value=?",
            )
            .get(req.user.id, w.service)
        ) {
          db.exec("ROLLBACK");
          return fail(res, 409, "درخواست باید در تهران و مطابق تخصص شما باشد.");
        }
        const opened = db
          .prepare(
            "SELECT COUNT(*) AS n FROM work_conversations WHERE professional=? AND created>=?",
          )
          .get(req.user.id, new Date(Date.now() - 86400000).toISOString()).n;
        if (opened >= 30) {
          db.exec("ROLLBACK");
          return fail(res, 429, "سقف گفتگوی جدید امروز پر شده است.");
        }
        const credit = db
          .prepare(
            "SELECT COALESCE(SUM(amount),0) AS n FROM wallet_ledger WHERE user_id=?",
          )
          .get(req.user.id).n;
        const spent = db
          .prepare(
            "SELECT COALESCE(SUM(amount),0) AS n FROM wallet_conversation_charges WHERE user_id=?",
          )
          .get(req.user.id).n;
        if (credit - spent < 10000) {
          db.exec("ROLLBACK");
          return fail(
            res,
            402,
            "موجودی کیف پول برای شروع گفتگو کافی نیست. ابتدا کیف پول را شارژ کنید.",
          );
        }
        const id = randomUUID();
        db.prepare(
          "INSERT INTO work_conversations (id,work,professional,created) VALUES (?,?,?,?)",
        ).run(id, w.id, req.user.id, now());
        db.prepare(
          "INSERT INTO wallet_conversation_charges VALUES (?,?,?,?)",
        ).run(id, req.user.id, 10000, Date.now());
        db.exec("COMMIT");
        res.status(201).json({ id });
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  );
  const canMessage = (t) =>
    t.status === "open" ||
    (activeStates.includes(t.status) && t.selected === t.id);
  const messageParticipants = db.prepare(`
    SELECT COUNT(DISTINCT m.sender) AS count FROM work_messages m
    WHERE m.thread=? AND m.sender IN (?,?)
      AND NOT EXISTS (SELECT 1 FROM work_phone_shares s WHERE s.message=m.id)
  `);
  const hasExchange = (t) =>
    messageParticipants.get(t.id, t.customer, t.professional).count === 2;
  const live = createConversationEvents({
    session: auth.session,
    canRead: (id, accountId) => Boolean(thread.get(id, accountId)),
  });
  app.get("/api/workspace/conversations/:id/events", signedIn, (req, res) => {
    if (req.method === "HEAD") return res.sendStatus(405);
    const t = thread.get(req.params.id, req.user.id);
    if (!t) return missing(res);
    return live.subscribe(req, res, t.id);
  });
  const phoneShare = db.prepare(
    "SELECT message FROM work_phone_shares WHERE thread=? AND sender=?",
  );
  app.post(
    "/api/workspace/conversations/:id/share-phone",
    signedIn,
    (req, res) => {
      const t = thread.get(req.params.id, req.user.id);
      if (!t) return missing(res);
      const sender = req.user.id;
      const phone = req.user.phone;
      if (!/^09\d{9}$/.test(phone))
        return fail(res, 400, "شماره موبایل حساب معتبر نیست.");
      db.exec("BEGIN IMMEDIATE");
      try {
        const previous = phoneShare.get(t.id, sender);
        if (previous || !canMessage(t)) {
          db.exec("ROLLBACK");
          return previous
            ? res.json({ id: previous.message })
            : fail(res, 409, "این گفتگو بسته شده است.");
        }
        if (!hasExchange(t)) {
          db.exec("ROLLBACK");
          return fail(res, 409, "اول مشتری و متخصص هرکدام یک پیام بفرستند.");
        }
        const label = sender === t.professional ? "متخصص" : "مشتری";
        const { lastInsertRowid: id } = db
          .prepare(
            "INSERT INTO work_messages (thread,sender,body,created) VALUES (?,?,?,?)",
          )
          .run(
            t.id,
            sender,
            `${label} شماره موبایل خود را به اشتراک گذاشت.`,
            now(),
          );
        db.prepare("INSERT INTO work_phone_shares VALUES (?,?,?,?)").run(
          t.id,
          sender,
          id,
          phone,
        );
        db.exec("COMMIT");
        live.publish(t.id);
        res.status(201).json({ id });
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  );
  app.get("/api/workspace/conversations/:id", signedIn, (req, res) => {
    const t = thread.get(req.params.id, req.user.id);
    if (!t) return missing(res);
    const before = Number(req.query.before);
    const messages = db
      .prepare(
        `SELECT m.id,m.sender,m.body,m.created,s.phone AS sharedPhone FROM work_messages m
      LEFT JOIN work_phone_shares s ON s.message=m.id
      WHERE m.thread=? AND m.id<? ORDER BY m.id DESC LIMIT 51`,
      )
      .all(
        t.id,
        Number.isSafeInteger(before) && before > 0
          ? before
          : Number.MAX_SAFE_INTEGER,
      );
    res.json({
      messages: messages.slice(0, 50).reverse(),
      hasOlder: messages.length > 50,
      writable: canMessage(t),
      hasExchange: hasExchange(t),
      status: t.status,
      selected: t.selected,
      phoneShared: Boolean(phoneShare.get(t.id, req.user.id)),
      accepted: Boolean(t.accepted),
      customerAccepted: t.selected === t.id && t.status !== "open",
      ...(req.user.id === t.customer && {
        canReviewProfessional:
          t.status === "completed" &&
          t.selected === t.id &&
          !db.prepare("SELECT 1 FROM work_reviews WHERE work=?").get(t.work),
      }),
      ...(req.user.id === t.professional && {
        canRateCustomer:
          t.status === "completed" &&
          t.selected === t.id &&
          !db
            .prepare("SELECT 1 FROM customer_work_ratings WHERE work=?")
            .get(t.work),
      }),
      address:
        req.user.id === t.customer ||
        (t.accepted &&
          t.selected === t.id &&
          ["hired", "awaiting_confirmation", "completed"].includes(t.status))
          ? db
              .prepare(
                "SELECT title,city,latitude,longitude,street,plaque,unit,postal_code AS postalCode FROM work_request_addresses WHERE work=?",
              )
              .get(t.work) || null
          : null,
    });
  });
  app.get(
    "/api/workspace/conversations/:id/customer-profile",
    auth.professional,
    (req, res) => {
      const t = thread.get(req.params.id, req.user.id);
      if (!t || t.professional !== req.user.id) return missing(res);
      const customer = db
        .prepare("SELECT name FROM users WHERE id=? AND role='customer'")
        .get(t.customer);
      if (!customer) return missing(res);
      res.json({ name: customer.name, rating: customerRating.get(t.customer) });
    },
  );
  app.post(
    "/api/workspace/conversations/:id/customer-rating",
    auth.professional,
    (req, res) => {
      const t = thread.get(req.params.id, req.user.id);
      if (
        !t ||
        t.professional !== req.user.id ||
        t.selected !== t.id ||
        t.status !== "completed"
      )
        return missing(res);
      const rating = req.body?.rating;
      if (!Number.isInteger(rating) || rating < 1 || rating > 5)
        return fail(res, 400, "امتیاز باید بین ۱ تا ۵ باشد.");
      const result = db
        .prepare("INSERT OR IGNORE INTO customer_work_ratings VALUES(?,?,?)")
        .run(t.work, t.customer, rating);
      if (!result.changes)
        return fail(res, 409, "برای این کار قبلاً امتیاز ثبت شده است.");
      res.status(201).json({ ok: true });
    },
  );
  app.get("/api/workspace/showcase", auth.professional, (req, res) => {
    res.json(showcase.all(req.user.id));
  });
  app.put(
    "/api/workspace/showcase/:slot",
    auth.professional,
    express.json({ limit: "260kb" }),
    (req, res) => {
      const slot = req.params.slot;
      if (!/^(avatar|[1-6])$/.test(slot)) return missing(res);
      const { caption = "", data } = req.body ?? {};
      if (
        !text(caption, 0, 100) ||
        typeof data !== "string" ||
        data.length > 253332
      )
        return fail(res, 400, "تصویر یا توضیح معتبر نیست.");
      const image = Buffer.from(data, "base64");
      if (
        image.subarray(0, 3).toString("hex") !== "ffd8ff" ||
        image.subarray(-2).toString("hex") !== "ffd9" ||
        image.toString("base64") !== data
      )
        return fail(res, 400, "تصویر باید JPEG معتبر باشد.");
      db.prepare(
        `INSERT INTO specialist_showcase VALUES (?,?,?,?)
      ON CONFLICT(user_id,id) DO UPDATE SET caption=excluded.caption,image=excluded.image`,
      ).run(req.user.id, slot, caption.trim(), image);
      res.json(showcase.all(req.user.id));
    },
  );
  app.delete("/api/workspace/showcase/:slot", auth.professional, (req, res) => {
    db.prepare("DELETE FROM specialist_showcase WHERE user_id=? AND id=?").run(
      req.user.id,
      req.params.slot,
    );
    res.json(showcase.all(req.user.id));
  });
  app.get(
    "/api/workspace/specialists/:id/showcase/:slot",
    signedIn,
    (req, res) => {
      const item = db
        .prepare(
          "SELECT image FROM specialist_showcase WHERE user_id=? AND id=?",
        )
        .get(req.params.id, req.params.slot);
      if (!item) return missing(res);
      res.type("image/jpeg").send(Buffer.from(item.image));
    },
  );
  app.put(
    "/api/workspace/conversations/:id/accept",
    auth.professional,
    (req, res) => {
      const t = thread.get(req.params.id, req.user.id);
      if (!t || t.professional !== req.user.id) return missing(res);
      if (
        !["open", "awaiting_acceptance", "hired"].includes(t.status) ||
        (t.selected && t.selected !== t.id)
      )
        return fail(res, 409, "این درخواست قابل پذیرش نیست.");
      if (t.status === "open" && !hasExchange(t))
        return fail(res, 409, "اول مشتری و متخصص هرکدام یک پیام بفرستند.");
      const profile = db
        .prepare(
          "SELECT specialties FROM professional_profiles WHERE user_id=?",
        )
        .get(req.user.id);
      const work = request.get(t.work);
      if (!profile || !JSON.parse(profile.specialties).includes(work.service))
        return missing(res);
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("UPDATE work_conversations SET accepted=1 WHERE id=?").run(
          t.id,
        );
        if (t.selected === t.id && t.status === "awaiting_acceptance")
          db.prepare(
            "UPDATE work_requests SET status='hired' WHERE id=? AND selected=? AND status='awaiting_acceptance'",
          ).run(t.work, t.id);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      live.publish(t.id);
      res.json({ accepted: true });
    },
  );
  app.post("/api/workspace/conversations/:id", signedIn, (req, res) => {
    const t = thread.get(req.params.id, req.user.id);
    if (!t) return missing(res);
    if (!canMessage(t)) return fail(res, 409, "این گفتگو بسته شده است.");
    const body = req.body?.body;
    if (!text(body, 1, 2000))
      return fail(res, 400, "پیام باید بین ۱ تا ۲۰۰۰ نویسه باشد.");
    const result = db
      .prepare(
        "INSERT INTO work_messages (thread,sender,body,created) VALUES (?,?,?,?)",
      )
      .run(t.id, req.user.id, body.trim(), now());
    live.publish(t.id);
    res.status(201).json({ id: result.lastInsertRowid });
  });
  app.put(
    "/api/workspace/conversations/:id/completion",
    auth.professional,
    (req, res) => {
      const t = thread.get(req.params.id, req.user.id);
      if (!t || t.selected !== t.id || t.professional !== req.user.id)
        return missing(res);
      if (t.status !== "hired")
        return fail(res, 409, "این کار در وضعیت انجام نیست.");
      db.prepare(
        "UPDATE work_requests SET status='awaiting_confirmation' WHERE id=?",
      ).run(t.work);
      live.publish(t.id);
      res.json({ status: "awaiting_confirmation" });
    },
  );
  app.put("/api/workspace/requests/:id/status", customerRole, (req, res) => {
    const w = request.get(req.params.id);
    if (!w || w.customer !== req.user.id) return missing(res);
    const { action, conversation } = req.body ?? {};
    let state;
    let selected = w.selected;
    if (
      action === "hire" &&
      w.status === "open" &&
      typeof conversation === "string"
    ) {
      const t = thread.get(conversation, req.user.id);
      if (!t || t.work !== w.id || !hasExchange(t))
        return fail(res, 400, "ابتدا مشتری و متخصص در گفتگو پیام بفرستند.");
      if (!t.accepted)
        return fail(res, 409, "ابتدا متخصص آمادگی خود را در گفتگو اعلام کند.");
      state = "hired";
      selected = t.id;
    } else if (
      action === "complete" &&
      ["hired", "awaiting_confirmation"].includes(w.status)
    )
      state = "completed";
    else if (action === "cancel" && activeStates.includes(w.status))
      state = "closed";
    else return fail(res, 409, "تغییر وضعیت این درخواست ممکن نیست.");
    const changed = db
      .prepare(
        "UPDATE work_requests SET status=?,selected=? WHERE id=? AND status=?",
      )
      .run(state, selected, w.id, w.status);
    if (!changed.changes)
      return fail(res, 409, "وضعیت درخواست تغییر کرده است. دوباره بررسی کنید.");
    for (const { id } of db
      .prepare("SELECT id FROM work_conversations WHERE work=?")
      .all(w.id))
      live.publish(id);
    res.json({ status: state });
  });
  app.post("/api/workspace/requests/:id/review", customerRole, (req, res) => {
    const w = request.get(req.params.id);
    if (!w || w.customer !== req.user.id) return missing(res);
    if (w.status !== "completed" || !reviewData(req.body))
      return fail(res, 400, "پس از تأیید انجام کار، امتیاز معتبر ثبت کنید.");
    const t = thread.get(w.selected, req.user.id);
    const result = db
      .prepare("INSERT OR IGNORE INTO work_reviews VALUES (?,?,?,?,?)")
      .run(
        w.id,
        t.professional,
        req.body.rating,
        (req.body.comment || "").trim(),
        now(),
      );
    if (!result.changes)
      return fail(res, 409, "برای این کار قبلاً نظر ثبت کرده‌اید.");
    res.status(201).json({ ok: true });
  });
  const bookingEligible =
    db.prepare(`SELECT a.professional_id AS professional FROM user_orders o
    JOIN bookings b ON b.id=o.booking_id JOIN order_details d ON d.booking_id=b.id
    JOIN order_assignments a ON a.booking_id=b.id AND a.ended_at IS NULL
    WHERE b.id=? AND o.user_id=? AND d.status='paid' AND b.date<=?`);
  const day = () =>
    new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
  app.get("/api/workspace/booking-review/:id", customerRole, (req, res) => {
    const booking = bookingEligible.get(req.params.id, req.user.id, day());
    const review =
      booking &&
      db
        .prepare("SELECT rating FROM booking_reviews WHERE booking=?")
        .get(req.params.id);
    res.json({
      eligible: Boolean(booking && !review),
      reviewed: Boolean(review),
    });
  });
  app.post("/api/workspace/booking-review/:id", customerRole, (req, res) => {
    const booking = bookingEligible.get(req.params.id, req.user.id, day());
    if (!booking) return missing(res);
    if (req.body?.completed !== true || !reviewData(req.body))
      return fail(res, 400, "انجام کار و امتیاز را تأیید کنید.");
    const result = db
      .prepare("INSERT OR IGNORE INTO booking_reviews VALUES (?,?,?,?,?)")
      .run(
        req.params.id,
        booking.professional,
        req.body.rating,
        (req.body.comment || "").trim(),
        now(),
      );
    if (!result.changes)
      return fail(res, 409, "برای این سفارش قبلاً نظر ثبت کرده‌اید.");
    res.status(201).json({ ok: true });
  });
  app.get("/api/workspace/specialists/:id", signedIn, (req, res) => {
    const person = db
      .prepare(
        `SELECT p.user_id AS id,p.city,p.specialties,p.accepting,
      COALESCE(s.first_name || ' ' || s.last_name,u.name) AS name,s.bio,s.experience,s.review_state
      FROM professional_profiles p JOIN users u ON u.id=p.user_id
      LEFT JOIN specialist_details s ON s.user_id=p.user_id WHERE p.user_id=?`,
      )
      .get(req.params.id);
    if (!person) return missing(res);
    const specialties = JSON.parse(person.specialties).filter((id) =>
      serviceName(id),
    );
    const ratings =
      "SELECT rating,comment,created FROM work_reviews WHERE professional=? UNION ALL SELECT rating,comment,created FROM booking_reviews WHERE professional=?";
    const reviews = db
      .prepare(`SELECT * FROM (${ratings}) ORDER BY created DESC LIMIT 20`)
      .all(person.id, person.id);
    const aggregate = db
      .prepare(
        `SELECT COUNT(*) AS count,AVG(rating) AS average FROM (${ratings})`,
      )
      .get(person.id, person.id);
    res.json({
      id: person.id,
      avatarUrl: identity.portraitUrl(person.id),
      name: person.name,
      city: serviceCity,
      bio: person.bio,
      experience: person.experience,
      verified: identity.verification(person.id) === "approved",
      specialties: specialties.map(serviceName),
      completedServices: completedServices
        .all(person.id, person.id)
        .map(({ service, count }) => ({
          name: serviceName(service) || "سایر خدمات",
          count,
        })),
      reviews,
      showcase: showcase.all(person.id),
      rates: db
        .prepare(
          "SELECT service,price FROM specialist_rates WHERE user_id=? ORDER BY service",
        )
        .all(person.id)
        .filter((r) => specialties.includes(r.service))
        .map((r) => ({ name: serviceName(r.service), price: r.price })),
      ...aggregate,
    });
  });
}

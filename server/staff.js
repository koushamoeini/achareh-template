import { randomUUID } from "node:crypto";

export function installStaff(app, db, auth) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id),
      subject TEXT NOT NULL, closed INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS support_owner ON support_tickets(owner, updated DESC);
    CREATE INDEX IF NOT EXISTS support_queue ON support_tickets(closed, updated DESC);
    CREATE TABLE IF NOT EXISTS support_messages (
      id INTEGER PRIMARY KEY, ticket TEXT NOT NULL REFERENCES support_tickets(id),
      author TEXT NOT NULL REFERENCES users(id), staff INTEGER NOT NULL, body TEXT NOT NULL,
      created INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS support_thread ON support_messages(ticket, id DESC);
    CREATE TABLE IF NOT EXISTS site_notice (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);
  `);
  const addMessage = db.prepare(
    "INSERT INTO support_messages(ticket,author,staff,body,created) VALUES(?,?,?,?,?)",
  );
  const summaries = "SELECT id,subject,closed,updated FROM support_tickets";
  const owned = db.prepare(summaries + " WHERE id=? AND owner=?");
  const any = db.prepare(summaries + " WHERE id=?");
  const messages = db.prepare(
    "SELECT id,staff,body,created FROM support_messages WHERE ticket=? AND id<? ORDER BY id DESC LIMIT 50",
  );
  const valid = (value, max) =>
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= max;
  const invalid = (res) =>
    res.status(400).json({ error: "متن را بررسی کنید و دوباره بفرستید." });
  const unavailable = (res) =>
    res.status(404).json({ error: "تیکت پیدا نشد." });
  const offset = (req) =>
    Math.max(0, Math.min(100000, Math.floor(Number(req.query.offset) || 0)));
  app.get("/api/support/tickets", auth.required, (req, res) =>
    res.json(
      db
        .prepare(
          summaries +
            " WHERE owner=? ORDER BY updated DESC, id DESC LIMIT 100 OFFSET ?",
        )
        .all(req.user.id, offset(req)),
    ),
  );
  app.post("/api/support/tickets", auth.required, (req, res) => {
    const { subject, body } = req.body ?? {};
    if (!valid(subject, 120) || !valid(body, 3000)) return invalid(res);
    const id = randomUUID();
    const now = Date.now();
    db.exec("BEGIN IMMEDIATE");
    try {
      const count = db
        .prepare(
          "SELECT count(*) AS n FROM support_tickets WHERE owner=? AND closed=0",
        )
        .get(req.user.id).n;
      if (count >= 5) {
        db.exec("ROLLBACK");
        return res.status(429).json({ error: "حداکثر پنج تیکت باز مجاز است." });
      }
      db.prepare("INSERT INTO support_tickets VALUES(?,?,?,0,?)").run(
        id,
        req.user.id,
        subject.trim(),
        now,
      );
      addMessage.run(id, req.user.id, 0, body.trim(), now);
      db.exec("COMMIT");
      res.status(201).json({ id });
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  });
  app.get("/api/staff/tickets", auth.support, (req, res) => {
    res.json(
      db
        .prepare(
          summaries +
            " WHERE closed=? ORDER BY updated DESC, id DESC LIMIT 100 OFFSET ?",
        )
        .all(req.query.closed === "1" ? 1 : 0, offset(req)),
    );
  });
  for (const staff of [false, true]) {
    const path = staff ? "/api/staff/tickets/:id" : "/api/support/tickets/:id";
    const guard = staff ? auth.support : auth.required;
    const getTicket = (req) =>
      staff ? any.get(req.params.id) : owned.get(req.params.id, req.user.id);
    app.get(path, guard, (req, res) => {
      const ticket = getTicket(req);
      if (!ticket) return unavailable(res);
      const before = Number(req.query.before) || Number.MAX_SAFE_INTEGER;
      res.json({
        ...ticket,
        messages: messages.all(ticket.id, before).reverse(),
      });
    });
    app.post(path, guard, (req, res) => {
      if (!valid(req.body?.body, 3000)) return invalid(res);
      db.exec("BEGIN IMMEDIATE");
      try {
        const ticket = getTicket(req);
        if (!ticket || ticket.closed) {
          db.exec("ROLLBACK");
          return res
            .status(ticket ? 409 : 404)
            .json({ error: "این تیکت برای پاسخ در دسترس نیست." });
        }
        const now = Date.now();
        addMessage.run(
          ticket.id,
          req.user.id,
          Number(staff),
          req.body.body.trim(),
          now,
        );
        db.prepare("UPDATE support_tickets SET updated=? WHERE id=?").run(
          now,
          ticket.id,
        );
        db.exec("COMMIT");
        res.status(201).json({ ok: true });
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    });
  }
  app.put("/api/staff/tickets/:id/status", auth.support, (req, res) => {
    if (typeof req.body?.closed !== "boolean") return invalid(res);
    const result = db
      .prepare("UPDATE support_tickets SET closed=?,updated=? WHERE id=?")
      .run(Number(req.body.closed), Date.now(), req.params.id);
    if (!result.changes) return unavailable(res);
    res.json({ ok: true });
  });
  app.get("/api/site-notice", (_req, res) =>
    res.json({
      body:
        db.prepare("SELECT body FROM site_notice WHERE id=1").get()?.body ?? "",
    }),
  );
  app.put("/api/admin/site-notice", auth.admin, (req, res) => {
    const { body } = req.body ?? {};
    if (typeof body !== "string" || body.length > 240) return invalid(res);
    db.prepare(
      "INSERT INTO site_notice VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body",
    ).run(body.trim());
    res.json({ ok: true });
  });
}

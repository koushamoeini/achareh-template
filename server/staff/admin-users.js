import { latinDigits } from "../../shared/location.js";

const userFields = `
  SELECT u.id,u.name,u.phone,u.role,u.created_at AS createdAt,
    EXISTS (SELECT 1 FROM site_admins a WHERE a.user_id=u.id) AS admin,
    EXISTS (SELECT 1 FROM site_support s WHERE s.user_id=u.id) AS support,
    EXISTS (SELECT 1 FROM identity_reviewers r WHERE r.user_id=u.id) AS identityReviewer,
    EXISTS (SELECT 1 FROM suspended_accounts x WHERE x.user_id=u.id) AS suspended,
    CASE WHEN u.role='professional' THEN CASE
      WHEN d.national_id IS NOT NULL AND
        (SELECT COUNT(*) FROM specialist_documents m WHERE m.user_id=u.id)=2
      THEN d.review_state ELSE 'incomplete' END END AS verification
  FROM users u LEFT JOIN specialist_details d ON d.user_id=u.id`;

const roles = {
  customer: "role='customer' AND NOT admin AND NOT support",
  professional: "role='professional'",
  admin: "admin",
  support: "support",
};

const sorts = {
  newest: '"createdAt" DESC,id DESC',
  oldest: '"createdAt",id',
  name: "name COLLATE NOCASE,id",
};

export function installAdminUsers(app, db, auth, serviceName) {
  db.exec(`CREATE TABLE IF NOT EXISTS admin_user_audit (
    id INTEGER PRIMARY KEY, actor TEXT NOT NULL REFERENCES users(id),
    target TEXT NOT NULL REFERENCES users(id), changes TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS admin_user_audit_target ON admin_user_audit(target,id DESC);`);
  const account = db.prepare(`${userFields} WHERE u.id=?`);
  const missing = (res) => res.status(404).json({ error: "کاربر پیدا نشد." });
  const sections = {
    site_admins: db.prepare("INSERT OR IGNORE INTO site_admins VALUES (?)"),
    site_support: db.prepare("INSERT OR IGNORE INTO site_support VALUES (?)"),
    identity_reviewers: db.prepare(
      "INSERT OR IGNORE INTO identity_reviewers VALUES (?)",
    ),
    suspended_accounts: db.prepare(
      "INSERT OR IGNORE INTO suspended_accounts VALUES (?)",
    ),
  };
  const remove = Object.fromEntries(
    Object.keys(sections).map((table) => [
      table,
      db.prepare(`DELETE FROM ${table} WHERE user_id=?`),
    ]),
  );
  const flag = (table, enabled, id) =>
    (enabled ? sections : remove)[table].run(id);
  const audit = db.prepare(
    "INSERT INTO admin_user_audit(actor,target,changes,created_at) VALUES (?,?,?,?)",
  );
  const revoke = db.prepare("DELETE FROM account_sessions WHERE user_id=?");

  app.get("/api/admin/users", auth.admin, (req, res) => {
    const query = String(req.query.q || "")
      .trim()
      .slice(0, 100);
    const where = [
      "(instr(lower(name), lower(?)) > 0 OR instr(phone, ?) > 0 OR id=?)",
    ];
    const args = [query, latinDigits(query), query];
    if (Object.hasOwn(roles, req.query.role)) where.push(roles[req.query.role]);
    if (req.query.status === "active") where.push("NOT suspended");
    if (req.query.status === "suspended") where.push("suspended");
    if (
      ["incomplete", "pending", "approved", "rejected"].includes(
        req.query.verification,
      )
    ) {
      where.push("verification=?");
      args.push(req.query.verification);
    }
    const filtered = `FROM (${userFields}) WHERE ${where.join(" AND ")}`;
    const sort = Object.hasOwn(sorts, req.query.sort)
      ? sorts[req.query.sort]
      : sorts.newest;
    const offset = Math.max(
      0,
      Math.min(100000, Math.floor(Number(req.query.offset) || 0)),
    );
    const rows = db
      .prepare(`SELECT * ${filtered} ORDER BY ${sort} LIMIT 50 OFFSET ?`)
      .all(...args, offset);
    if (req.query.page !== "1") return res.json(rows);
    const { total } = db
      .prepare(`SELECT COUNT(*) AS total ${filtered}`)
      .get(...args);
    res.json({
      rows,
      total,
      canReviewIdentity: auth.canReviewIdentity(req.user.id),
      actor: req.user.id,
    });
  });

  app.get("/api/admin/users/:id", auth.admin, (req, res) => {
    const user = account.get(req.params.id);
    if (!user) return missing(res);
    const id = user.id;
    const profile = db
      .prepare(
        "SELECT p.specialties,d.first_name AS firstName,d.last_name AS lastName FROM specialist_details d LEFT JOIN professional_profiles p ON p.user_id=d.user_id WHERE d.user_id=?",
      )
      .get(id);
    const requests = db
      .prepare(
        `
      SELECT w.id,w.title,w.city,w.status,w.created FROM work_requests w
      WHERE w.customer=? OR EXISTS (SELECT 1 FROM work_conversations c WHERE c.work=w.id AND c.professional=?)
      ORDER BY w.created DESC LIMIT 10`,
      )
      .all(id, id);
    const tickets = db
      .prepare(
        "SELECT id,subject,closed,updated FROM support_tickets WHERE owner=? ORDER BY updated DESC LIMIT 10",
      )
      .all(id);
    const wallet =
      user.role === "professional"
        ? {
            balance: db
              .prepare(
                `SELECT
        COALESCE((SELECT SUM(amount) FROM wallet_ledger WHERE user_id=?),0)
        - COALESCE((SELECT SUM(amount) FROM wallet_conversation_charges WHERE user_id=?),0) AS balance`,
              )
              .get(id, id).balance,
            transactions: db
              .prepare(
                `SELECT id,amount,status,created_at AS createdAt
        FROM wallet_payments WHERE user_id=? ORDER BY created_at DESC LIMIT 10`,
              )
              .all(id),
          }
        : null;
    const activity = db
      .prepare(
        `SELECT users.name AS actor,changes,admin_user_audit.created_at AS createdAt
      FROM admin_user_audit JOIN users ON users.id=actor WHERE target=? ORDER BY admin_user_audit.id DESC LIMIT 10`,
      )
      .all(id);
    res.json({
      user,
      requests,
      tickets,
      wallet,
      activity,
      profile: profile && {
        firstName: profile.firstName,
        lastName: profile.lastName,
        specialties: JSON.parse(profile.specialties || "[]").map(
          (key) => serviceName(key) || key,
        ),
      },
    });
  });

  app.patch("/api/admin/users/:id", auth.admin, (req, res) => {
    const current = account.get(req.params.id);
    if (!current) return missing(res);
    const {
      name,
      admin,
      support,
      identityReviewer,
      suspended,
      revokeSessions,
    } = req.body ?? {};
    if (
      typeof name !== "string" ||
      name.trim().length < 3 ||
      name.trim().length > 100 ||
      [admin, support, identityReviewer, suspended, revokeSessions].some(
        (value) => typeof value !== "boolean",
      ) ||
      (identityReviewer && !admin) ||
      (current.role !== "customer" && (admin || support))
    )
      return res
        .status(400)
        .json({ error: "مشخصات و دسترسی‌های حساب را بررسی کنید." });
    const accessChanged = Object.entries({
      admin,
      support,
      identityReviewer,
      suspended,
    }).some(([key, value]) => value !== Boolean(current[key]));
    if (req.user.id === current.id && (accessChanged || revokeSessions))
      return res
        .status(409)
        .json({
          error: "دسترسی و نشست‌های حساب فعال خودتان را نمی‌توانید تغییر دهید.",
        });
    if (
      identityReviewer !== Boolean(current.identityReviewer) &&
      !auth.canReviewIdentity(req.user.id)
    )
      return res
        .status(403)
        .json({
          error: "تغییر مجوز مدارک فقط برای مدیر دارای این مجوز ممکن است.",
        });

    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("UPDATE users SET name=? WHERE id=?").run(
        name.trim(),
        current.id,
      );
      flag("site_admins", admin, current.id);
      flag("site_support", support, current.id);
      flag("identity_reviewers", identityReviewer, current.id);
      flag("suspended_accounts", suspended, current.id);
      if (accessChanged || revokeSessions) revoke.run(current.id);
      const changes = [];
      if (name.trim() !== current.name) changes.push("ویرایش نام");
      if (accessChanged) changes.push("تغییر دسترسی یا وضعیت حساب");
      if (accessChanged || revokeSessions) changes.push("بستن نشست‌ها");
      if (changes.length)
        audit.run(req.user.id, current.id, changes.join("، "), Date.now());
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    res.json({ user: account.get(current.id) });
  });
}

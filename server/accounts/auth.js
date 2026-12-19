import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { rateLimit } from "express-rate-limit";
import { latinDigits } from "../../shared/location.js";
import { installSmsSandbox } from "./sms-sandbox.js";
import { nationalIdValid } from "../../shared/national-id.js";
import { createNationalMatchChecker } from "./national-match.js";
const scrypt = promisify(scryptCallback),
  digest = (value) => createHash("sha256").update(value).digest("hex");
const ttl = 30 * 86400000;
const passwordValid = (value) =>
  typeof value === "string" &&
  value.length >= 10 &&
  value.length <= 128 &&
  Buffer.byteLength(value, "utf8") <= 256;
async function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const key = await scrypt(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$32768$${salt}$${key.toString("hex")}`;
}
async function checkPassword(password, stored) {
  const [, cost, salt, expected] = stored.split("$");
  if (cost !== "32768" || !salt || !expected) return false;
  const actual = await hashPassword(password, salt);
  return timingSafeEqual(
    Buffer.from(actual.split("$")[3], "hex"),
    Buffer.from(expected, "hex"),
  );
}
const dummy = await hashPassword("not-a-real-account-password");
export function installAuth(
  app,
  db,
  {
    production = false,
    smsSandbox = false,
    customerSignupSandbox = false,
    specialistSignupSandbox = false,
    claimGuestOrders = () => {},
    registerIdentity,
    identityAvailable = false,
    requireSpecialistOnboarding = false,
    nationalMatchProvider,
    portraitUrl = () => null,
  } = {},
) {
  const sandbox = !production && smsSandbox;
  const verifySms = installSmsSandbox(app, {
    local: sandbox,
    customerSignup: customerSignupSandbox,
    specialistSignup: specialistSignupSandbox,
    checkNationalId: specialistSignupSandbox
      ? createNationalMatchChecker(db, nationalMatchProvider)
      : undefined,
  });
  db.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS account_sessions (hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS user_orders (booking_id TEXT PRIMARY KEY REFERENCES bookings(id),user_id TEXT NOT NULL REFERENCES users(id));
 CREATE INDEX IF NOT EXISTS user_orders_owner ON user_orders(user_id);`);
  if (
    !db
      .prepare("PRAGMA table_info(users)")
      .all()
      .some((column) => column.name === "role")
  ) {
    db.exec(
      "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','professional'))",
    );
  }
  const cookieName = production
    ? "__Host-khaneyar_account"
    : "khaneyar_account";
  db.exec(
    `CREATE TABLE IF NOT EXISTS site_admins (user_id TEXT PRIMARY KEY REFERENCES users(id));
     CREATE TABLE IF NOT EXISTS identity_reviewers (user_id TEXT PRIMARY KEY REFERENCES site_admins(user_id) ON DELETE CASCADE);`,
  );
  const hasAdmin = db.prepare("SELECT 1 FROM site_admins WHERE user_id=?");
  db.exec(
    "CREATE TABLE IF NOT EXISTS site_support (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE)",
  );
  const hasSupport = db.prepare("SELECT 1 FROM site_support WHERE user_id=?");
  const canReviewIdentity = db.prepare(
    "SELECT 1 FROM identity_reviewers WHERE user_id=?",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS suspended_accounts (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE)",
  );
  const suspended = db.prepare(
    "SELECT 1 FROM suspended_accounts WHERE user_id=?",
  );
  const cookieOptions = {
    path: "/",
    httpOnly: true,
    secure: production,
    sameSite: "lax",
  };
  function session(req) {
    const raw = req
      .get("Cookie")
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(cookieName + "="))
      ?.slice(cookieName.length + 1);
    if (!raw || !/^[a-f0-9]{64}$/.test(raw)) return null;
    return (
      db
        .prepare(
          "SELECT s.hash,u.id,u.name,u.phone,u.role FROM account_sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires_at>? AND NOT EXISTS (SELECT 1 FROM suspended_accounts x WHERE x.user_id=u.id)",
        )
        .get(digest(raw), Date.now()) || null
    );
  }
  function publicUser(row) {
    return row
      ? {
          id: row.id,
          name: row.name,
          phone: row.phone,
          role: row.role,
          ...(row.role === "professional" && {
            avatarUrl: portraitUrl(row.id),
          }),
          admin: !!hasAdmin.get(row.id),
          ...(hasSupport.get(row.id) && { support: true }),
          ...(canReviewIdentity.get(row.id) && { identityReviewer: true }),
        }
      : null;
  }
  function createSession(req, res, user) {
    const previous = session(req);
    if (previous)
      db.prepare("DELETE FROM account_sessions WHERE hash=?").run(
        previous.hash,
      );
    const token = randomBytes(32).toString("hex");
    db.prepare("INSERT INTO account_sessions VALUES (?,?,?)").run(
      digest(token),
      user.id,
      Date.now() + ttl,
    );
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: ttl });
    if (
      user.role === "customer" &&
      !hasAdmin.get(user.id) &&
      !hasSupport.get(user.id)
    )
      claimGuestOrders(req, user.id);
  }
  function required(req, res, next) {
    const user = session(req);
    if (!user)
      return res.status(401).json({
        error: "برای ادامه ابتدا وارد حساب خود شوید.",
        code: "AUTH_REQUIRED",
      });
    req.user = user;
    next();
  }
  function only(role) {
    return (req, res, next) =>
      required(req, res, () => {
        if (req.user.role !== role)
          return res
            .status(403)
            .json({ error: "این بخش برای نقش حساب شما در دسترس نیست." });
        next();
      });
  }
  const loginLimit = rateLimit({
    windowMs: 15 * 60000,
    limit: 12,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: {
      error: "تلاش‌های ورود زیاد است. ۱۵ دقیقه دیگر دوباره امتحان کنید.",
    },
  });
  const signupLimit = rateLimit({
    windowMs: 60 * 60000,
    limit: 8,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "تعداد ثبت‌نام‌ها زیاد است. یک ساعت دیگر امتحان کنید." },
  });
  app.get("/api/auth/me", (req, res) =>
    res.json({
      user: publicUser(session(req)),
      ...(sandbox ? { smsSandbox: true } : {}),
      ...(customerSignupSandbox ? { customerSignupSandbox: true } : {}),
      ...(specialistSignupSandbox ? { specialistSignupSandbox: true } : {}),
    }),
  );
  app.post("/api/auth/register", signupLimit, async (req, res) => {
    const { firstName, lastName, password, role = "customer" } = req.body ?? {},
      name =
        typeof firstName === "string" && typeof lastName === "string"
          ? firstName.trim() + " " + lastName.trim()
          : "",
      nationalId = latinDigits(req.body?.nationalId).trim(),
      phone = latinDigits(req.body?.phone).trim();
    if (
      !["customer", "professional"].includes(role) ||
      [firstName, lastName].some(
        (value) =>
          typeof value !== "string" ||
          value.trim().length < 2 ||
          value.trim().length > 60,
      ) ||
      (role === "professional" &&
        !specialistSignupSandbox &&
        !nationalIdValid(nationalId)) ||
      typeof name !== "string" ||
      name.trim().length < 3 ||
      name.trim().length > 100 ||
      !/^09\d{9}$/.test(phone) ||
      !passwordValid(password)
    )
      return res.status(400).json({
        error:
          role === "professional"
            ? "نام، نام خانوادگی، کد ملی و موبایل معتبر و رمز عبور ۱۰ تا ۱۲۸ کاراکتری وارد کنید."
            : "نام، نام خانوادگی، موبایل معتبر و رمز عبور ۱۰ تا ۱۲۸ کاراکتری وارد کنید.",
      });
    if (role === "professional" && !identityAvailable)
      return res
        .status(503)
        .json({ error: "ثبت اطلاعات هویتی موقتاً در دسترس نیست." });
    if (
      role === "professional" &&
      requireSpecialistOnboarding &&
      !specialistSignupSandbox
    )
      return res
        .status(503)
        .json({
          error: "ثبت‌نام متخصص تا اتصال سرویس تأیید موبایل در دسترس نیست.",
        });
    if (db.prepare("SELECT id FROM users WHERE phone=?").get(phone))
      return res.status(409).json({
        error: "با این اطلاعات ثبت‌نام ممکن نشد. اگر حساب دارید، وارد شوید.",
      });
    if (!verifySms(req, res, { phone, role, purpose: "register" })) return;
    const passwordHash = await hashPassword(password),
      id = randomUUID();
    try {
      db.exec("BEGIN IMMEDIATE");
      db.prepare(
        "INSERT INTO users (id,name,phone,password_hash,created_at,role) VALUES (?,?,?,?,?,?)",
      ).run(
        id,
        name.trim(),
        phone,
        passwordHash,
        new Date().toISOString(),
        role,
      );
      if (role === "professional")
        registerIdentity(id, {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          nationalId,
          onboarding: specialistSignupSandbox,
        });
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      if (e.code?.startsWith("ERR_SQLITE") || e.code === "23505")
        return res
          .status(409)
          .json({ error: "ثبت‌نام انجام نشد. اطلاعات را بررسی کنید." });
      throw e;
    }
    const user = { id, name: name.trim(), phone, role };
    createSession(req, res, user);
    res.status(201).json({ user });
  });
  app.post(
    ["/api/auth/login", "/api/auth/staff-login"],
    loginLimit,
    async (req, res) => {
      const phone = latinDigits(req.body?.phone).trim(),
        password = req.body?.password;
      if (
        typeof password !== "string" ||
        password.length > 128 ||
        Buffer.byteLength(password, "utf8") > 256
      )
        return res
          .status(401)
          .json({ error: "شماره موبایل یا رمز عبور نادرست است." });
      const user = /^09\d{9}$/.test(phone)
        ? db.prepare("SELECT * FROM users WHERE phone=?").get(phone)
        : null;
      const valid = await checkPassword(password, user?.password_hash || dummy);
      if (
        !user ||
        !valid ||
        (req.path === "/api/auth/staff-login" &&
          !hasAdmin.get(user.id) &&
          !hasSupport.get(user.id)) ||
        (req.body?.role !== undefined && req.body.role !== user.role)
      )
        return res
          .status(401)
          .json({ error: "شماره موبایل یا رمز عبور نادرست است." });
      if (!verifySms(req, res, { phone, role: user.role, purpose: "login" }))
        return;
      if (suspended.get(user.id))
        return res.status(403).json({ error: "این حساب غیرفعال است." });
      createSession(req, res, user);
      res.json({ user: publicUser(user) });
    },
  );
  app.post("/api/auth/logout", (req, res) => {
    const current = session(req);
    if (current)
      db.prepare("DELETE FROM account_sessions WHERE hash=?").run(current.hash);
    res.clearCookie(cookieName, cookieOptions);
    res.json({ ok: true });
  });
  app.put("/api/auth/profile", only("customer"), (req, res) => {
    if (hasAdmin.get(req.user.id) || hasSupport.get(req.user.id))
      return res
        .status(403)
        .json({ error: "این حساب فقط برای پنل کارکنان است." });
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (
      name.length < 3 ||
      name.length > 100 ||
      /[\u0000-\u001f\u007f]/u.test(name)
    )
      return res
        .status(400)
        .json({ error: "نام حساب باید بین ۳ تا ۱۰۰ نویسه باشد." });
    db.prepare("UPDATE users SET name=? WHERE id=?").run(name, req.user.id);
    res.json({ user: publicUser({ ...req.user, name }) });
  });
  app.post("/api/auth/password", required, loginLimit, async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (
      typeof currentPassword !== "string" ||
      currentPassword.length > 128 ||
      !passwordValid(newPassword)
    )
      return res
        .status(400)
        .json({ error: "رمز فعلی و رمز جدید معتبر وارد کنید." });
    const user = db.prepare("SELECT * FROM users WHERE id=?").get(req.user.id);
    if (!(await checkPassword(currentPassword, user.password_hash)))
      return res.status(400).json({ error: "رمز فعلی نادرست است." });
    const hashed = await hashPassword(newPassword);
    db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(
      hashed,
      user.id,
    );
    db.prepare("DELETE FROM account_sessions WHERE user_id=?").run(user.id);
    createSession(req, res, user);
    res.json({ ok: true });
  });
  return {
    session,
    isAdmin: (id) => Boolean(hasAdmin.get(id)),
    canReviewIdentity: (id) => Boolean(canReviewIdentity.get(id)),
    isStaff: (id) => Boolean(hasAdmin.get(id) || hasSupport.get(id)),
    required,
    support: (req, res, next) =>
      required(req, res, () => {
        if (!hasAdmin.get(req.user.id) && !hasSupport.get(req.user.id))
          return res.status(403).json({ error: "دسترسی پشتیبانی لازم است." });
        next();
      }),
    admin: (req, res, next) =>
      required(req, res, () => {
        if (!hasAdmin.get(req.user.id))
          return res.status(403).json({ error: "دسترسی مدیریت لازم است." });
        next();
      }),
    identityReviewer: (req, res, next) =>
      required(req, res, () => {
        if (!canReviewIdentity.get(req.user.id))
          return res
            .status(403)
            .json({ error: "مجوز بررسی مدارک هویتی لازم است." });
        next();
      }),
    customer: only("customer"),
    professional: only("professional"),
  };
}

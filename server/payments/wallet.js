import { randomUUID } from "node:crypto";

// Amounts are always integer tomans. This ledger contains sandbox funds only.
export function installWallet(app, db, auth, { gateway, origin }) {
  db.exec(`CREATE TABLE IF NOT EXISTS wallet_payments (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
    amount INTEGER NOT NULL CHECK(amount BETWEEN 10000 AND 5000000),
    authority TEXT UNIQUE, status TEXT NOT NULL, ref_id TEXT, created_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_open_wallet_payment ON wallet_payments(user_id)
    WHERE status IN ('requesting','pending');
  CREATE UNIQUE INDEX IF NOT EXISTS wallet_receipt ON wallet_payments(ref_id) WHERE ref_id IS NOT NULL;
  CREATE TABLE IF NOT EXISTS wallet_ledger (
    payment_id TEXT PRIMARY KEY REFERENCES wallet_payments(id),
    user_id TEXT NOT NULL REFERENCES users(id), amount INTEGER NOT NULL CHECK(amount>0),
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS wallet_owner ON wallet_ledger(user_id,created_at);`);
  const fail = (res, code, error) => res.status(code).json({ error });
  app.get("/api/professional/wallet", auth.professional, (req, res) => {
    res.json({
      sandbox: true,
      balance: db
        .prepare(
          "SELECT COALESCE((SELECT SUM(amount) FROM wallet_ledger WHERE user_id=?),0) - COALESCE((SELECT SUM(amount) FROM wallet_conversation_charges WHERE user_id=?),0) AS n",
        )
        .get(req.user.id, req.user.id).n,
      charges: db
        .prepare(
          "SELECT c.conversation_id AS id,c.amount,c.created_at AS createdAt,w.title FROM wallet_conversation_charges c JOIN work_conversations t ON t.id=c.conversation_id JOIN work_requests w ON w.id=t.work WHERE c.user_id=? ORDER BY c.created_at DESC LIMIT 50",
        )
        .all(req.user.id),
      transactions: db
        .prepare(
          `SELECT id,amount,status,ref_id AS reference,created_at AS createdAt,authority
        FROM wallet_payments WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 50`,
        )
        .all(req.user.id)
        .map(({ authority, ...row }) => ({
          ...row,
          ...(row.status === "pending"
            ? { url: `https://sandbox.zarinpal.com/pg/StartPay/${authority}` }
            : {}),
        })),
    });
  });
  app.post(
    "/api/professional/wallet/topups",
    auth.professional,
    async (req, res) => {
      const amount = req.body?.amount;
      if (!Number.isInteger(amount) || amount < 10000 || amount > 5000000)
        return fail(res, 400, "مبلغ باید بین ۱۰ هزار تا ۵ میلیون تومان باشد.");
      const user = req.user.id;
      db.prepare(
        "UPDATE wallet_payments SET status='failed' WHERE user_id=? AND status='requesting' AND created_at<?",
      ).run(user, Date.now() - 60000);
      const open = db
        .prepare(
          "SELECT * FROM wallet_payments WHERE user_id=? AND status IN ('pending','requesting')",
        )
        .get(user);
      if (open?.status === "pending")
        return res.json({
          url: `https://sandbox.zarinpal.com/pg/StartPay/${open.authority}`,
        });
      if (open)
        return fail(
          res,
          409,
          "در حال اتصال به درگاه هستیم. چند لحظه صبر کنید.",
        );
      const count = db
        .prepare(
          "SELECT COUNT(*) AS n FROM wallet_payments WHERE user_id=? AND created_at>?",
        )
        .get(user, Date.now() - 3600000).n;
      if (count >= 10)
        return fail(res, 429, "سقف تلاش پرداخت در این ساعت پر شده است.");
      const id = randomUUID();
      db.prepare(
        "INSERT INTO wallet_payments (id,user_id,amount,status,created_at) VALUES (?,?,?,'requesting',?)",
      ).run(id, user, amount, Date.now());
      try {
        const payment = await gateway.request({
          amountToman: amount,
          callbackUrl: `${origin}/api/wallet/callback`,
          description: `شارژ آزمایشی کیف پول همه فن حریف ${id}`,
        });
        db.prepare(
          "UPDATE wallet_payments SET authority=?,status='pending' WHERE id=?",
        ).run(payment.authority, id);
        res.status(201).json({ url: payment.url });
      } catch {
        db.prepare("UPDATE wallet_payments SET status='failed' WHERE id=?").run(
          id,
        );
        fail(res, 502, "اتصال به سندباکس زرین‌پال ممکن نشد. دوباره تلاش کنید.");
      }
    },
  );
  // The return URL is public. Credit only the owner stored before going to the gateway.
  app.get("/api/wallet/callback", async (req, res) => {
    const authority = req.query.Authority;
    const redirect = (state) =>
      res.redirect(`${origin}/professional?tab=wallet&payment=${state}`);
    if (
      typeof authority !== "string" ||
      !/^S[a-zA-Z0-9]{20,60}$/.test(authority)
    )
      return redirect("invalid");
    const payment = db
      .prepare("SELECT * FROM wallet_payments WHERE authority=?")
      .get(authority);
    if (!payment) return redirect("invalid");
    if (payment.status === "paid") return redirect("paid");
    if (req.query.Status !== "OK") {
      db.prepare(
        "UPDATE wallet_payments SET status='cancelled' WHERE id=? AND status='pending'",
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
          "UPDATE wallet_payments SET status='failed' WHERE id=? AND status!='paid'",
        ).run(payment.id);
        return redirect("failed");
      }
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("INSERT OR IGNORE INTO wallet_ledger VALUES (?,?,?,?)").run(
          payment.id,
          payment.user_id,
          payment.amount,
          Date.now(),
        );
        db.prepare(
          "UPDATE wallet_payments SET status='paid',ref_id=? WHERE id=?",
        ).run(result.refId, payment.id);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      return redirect("paid");
    } catch {
      return redirect("unverified");
    }
  });
}

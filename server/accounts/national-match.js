// The provider accepts a normalized phone and national ID and returns a boolean.
// Check quotas before invoking it so switching on a paid provider does not change policy.
export function createNationalMatchChecker(db, provider = async () => true) {
  db.exec(`CREATE TABLE IF NOT EXISTS national_match_budget (
    phone TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL, last_attempt INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS national_match_budget_expiry ON national_match_budget(expires)`);
  const reserve = db.prepare(`
    INSERT INTO national_match_budget VALUES (?, 1, ?, ?)
    ON CONFLICT(phone) DO UPDATE SET
      attempts=CASE WHEN national_match_budget.expires<=excluded.last_attempt THEN 1 ELSE national_match_budget.attempts+1 END,
      expires=CASE WHEN national_match_budget.expires<=excluded.last_attempt THEN excluded.expires ELSE national_match_budget.expires END,
      last_attempt=excluded.last_attempt
    WHERE national_match_budget.expires<=excluded.last_attempt OR
      (national_match_budget.attempts<3 AND national_match_budget.last_attempt<=excluded.last_attempt-30000)
  `);
  const clean = db.prepare(
    "DELETE FROM national_match_budget WHERE expires<=?",
  );
  return async (phone, nationalId) => {
    const now = Date.now();
    clean.run(now);
    if (!reserve.run(phone, now + 24 * 60 * 60_000, now).changes)
      return "limited";
    return (await provider({ phone, nationalId })) === true
      ? "matched"
      : "mismatch";
  };
}

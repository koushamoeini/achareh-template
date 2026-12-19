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
      attempts=CASE WHEN expires<=excluded.last_attempt THEN 1 ELSE attempts+1 END,
      expires=CASE WHEN expires<=excluded.last_attempt THEN excluded.expires ELSE expires END,
      last_attempt=excluded.last_attempt
    WHERE expires<=excluded.last_attempt OR (attempts<3 AND last_attempt<=excluded.last_attempt-30000)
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

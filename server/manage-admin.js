import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { latinDigits } from "../shared/location.js";

const [action, phoneInput] = process.argv.slice(2);
const phone = latinDigits(phoneInput || "").trim();
if (!["grant", "revoke"].includes(action) || !/^09\d{9}$/.test(phone)) {
  console.error("Usage: npm run admin -- grant|revoke <customer-mobile>");
  process.exit(1);
}
if (!existsSync("data/bookings.sqlite")) {
  console.error("Start the site and register a customer account first.");
  process.exit(1);
}
const db = new DatabaseSync("data/bookings.sqlite");
try {
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
  const customer = db
    .prepare("SELECT id FROM users WHERE phone=? AND role='customer'")
    .get(phone);
  if (!customer)
    throw Error("Register the customer account before granting access.");
  if (action === "grant")
    db.prepare("INSERT OR IGNORE INTO site_admins VALUES (?)").run(customer.id);
  else db.prepare("DELETE FROM site_admins WHERE user_id=?").run(customer.id);
  console.log(
    action === "grant"
      ? "Admin access granted. Sign in at /admin."
      : "Admin access revoked.",
  );
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  db.close();
}

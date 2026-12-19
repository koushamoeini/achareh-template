import { DatabaseSync } from "node:sqlite";
import { PostgresDatabase } from "./storage/postgres.js";
import { existsSync } from "node:fs";
import { latinDigits } from "../shared/location.js";

const [action, phoneInput] = process.argv.slice(2);
const phone = latinDigits(phoneInput || "").trim();
if (
  ![
    "grant",
    "revoke",
    "grant-identity",
    "revoke-identity",
    "grant-support",
    "revoke-support",
  ].includes(action) ||
  !/^09\d{9}$/.test(phone)
) {
  console.error(
    "Usage: npm run admin -- grant|revoke|grant-identity|revoke-identity|grant-support|revoke-support <customer-mobile>",
  );
  process.exit(1);
}
const postgres = process.env.MARKETPLACE_STORAGE === "postgres";
if (!postgres && !existsSync("data/bookings.sqlite")) {
  console.error("Start the site and register a customer account first.");
  process.exit(1);
}
const db = postgres
  ? new PostgresDatabase({ exclusive: false })
  : new DatabaseSync("data/bookings.sqlite");
try {
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
  const customer = db
    .prepare("SELECT id FROM users WHERE phone=? AND role='customer'")
    .get(phone);
  if (!customer)
    throw Error("Register the customer account before granting access.");
  if (action === "grant-support") {
    db.prepare("INSERT OR IGNORE INTO site_support VALUES (?)").run(
      customer.id,
    );
    console.log("Support access granted. Sign in at /admin/support.");
  } else if (action === "revoke-support") {
    db.prepare("DELETE FROM site_support WHERE user_id=?").run(customer.id);
    console.log("Support access revoked.");
  } else if (action === "grant-identity") {
    if (
      !db.prepare("SELECT 1 FROM site_admins WHERE user_id=?").get(customer.id)
    )
      throw Error("Grant general admin access first.");
    db.prepare("INSERT OR IGNORE INTO identity_reviewers VALUES (?)").run(
      customer.id,
    );
    console.log("Identity review access granted. Sign in at /admin/identity.");
  } else if (action === "revoke-identity") {
    db.prepare("DELETE FROM identity_reviewers WHERE user_id=?").run(
      customer.id,
    );
    console.log("Identity review access revoked.");
  } else if (action === "grant") {
    db.prepare("INSERT OR IGNORE INTO site_admins VALUES (?)").run(customer.id);
    console.log("Admin access granted. Sign in at /admin.");
  } else {
    db.prepare("DELETE FROM site_admins WHERE user_id=?").run(customer.id);
    console.log("Admin access revoked.");
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  db.close();
}

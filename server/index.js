import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createApp } from "./app.js";
import { createReverseGeocoder } from "./work/location.js";
import { createZarinpal } from "./payments/zarinpal.js";
import { attachWeb } from "./web.js";
mkdirSync("data", { recursive: true, mode: 0o700 });
const configuredIdentityKey = process.env.IDENTITY_ENCRYPTION_KEY;
if (configuredIdentityKey && !/^[a-f0-9]{64}$/i.test(configuredIdentityKey))
  throw new Error("IDENTITY_ENCRYPTION_KEY must be a 32-byte hexadecimal key.");
let identityKey = configuredIdentityKey
  ? Buffer.from(configuredIdentityKey, "hex")
  : undefined;
if (!identityKey) {
  const path =
    process.env.NODE_ENV === "production"
      ? "data/identity.key"
      : "data/identity-dev.key";
  try {
    writeFileSync(path, randomBytes(32), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  identityKey = readFileSync(path);
}
const { app, db } = createApp("data/bookings.sqlite", {
  geocoder: createReverseGeocoder({
    baseUrl: process.env.GEOCODER_BASE_URL || "https://photon.komoot.io",
  }),
  gateway: createZarinpal({ merchantId: process.env.ZARINPAL_MERCHANT_ID }),
  production: process.env.NODE_ENV === "production",
  catalogOrigin: process.env.KHANEYAR_CATALOG_ORIGIN,
  smsSandbox:
    process.argv.includes("--dev") && process.env.SMS_LOGIN_SANDBOX === "true",
  customerSignupSandbox:
    process.argv.includes("--dev") ||
    process.env.CUSTOMER_SIGNUP_SMS_SANDBOX === "true",
  specialistSignupSandbox:
    process.argv.includes("--dev") ||
    process.env.SPECIALIST_SIGNUP_SANDBOX === "true",
  trustedProxy: process.env.TRUST_PROXY,
  identityKey,
  postgres:
    process.env.MARKETPLACE_STORAGE === "postgres"
      ? {
          onUnavailable: () =>
            setImmediate(() => {
              console.error(
                "Marketplace PostgreSQL connection lost. Restarting the process.",
              );
              process.exit(1);
            }),
        }
      : undefined,
  requireSpecialistOnboarding: true,
  baseUrl:
    process.env.APP_BASE_URL ||
    (process.argv.includes("--dev")
      ? "http://127.0.0.1:5173"
      : "http://127.0.0.1:3001"),
});
if (!process.argv.includes("--dev")) {
  const { render } = await import("../dist/server/entry-server.js");
  attachWeb(app, {
    render,
    siteUrl: process.env.SITE_URL || "https://kmoeini.ir",
    indexable: process.env.SEO_INDEXABLE === "true",
    googleVerification: process.env.GOOGLE_SITE_VERIFICATION,
  });
}
const server = app.listen(process.env.PORT || 3001, "127.0.0.1", () =>
  console.log(
    `API${process.argv.includes("--dev") ? "" : " and SSR site"}: http://127.0.0.1:${process.env.PORT || 3001}`,
  ),
);
server.requestTimeout = 30000;
server.headersTimeout = 15000;
server.keepAliveTimeout = 5000;
server.maxHeadersCount = 100;
server.maxRequestsPerSocket = 100;
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  });

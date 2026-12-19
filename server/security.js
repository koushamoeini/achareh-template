import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { randomBytes } from "node:crypto";
export function protect(
  app,
  { origin, production = false, trustedProxy = false },
) {
  app.disable("x-powered-by");
  app.set("query parser", "simple");
  app.set("trust proxy", trustedProxy === "loopback" ? "loopback" : false);
  app.use((req, res, next) => {
    res.locals.cspNonce = randomBytes(18).toString("base64");
    next();
  });
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", (req, res) => `'nonce-${res.locals.cspNonce}'`],
          styleSrc: ["'self'"],
          imgSrc: [
            "'self'",
            "data:",
            "blob:",
            "https://tile.openstreetmap.org",
            "https://tiles.openfreemap.org",
          ],
          fontSrc: ["'self'"],
          connectSrc: ["'self'", "https://tiles.openfreemap.org"],
          workerSrc: ["'self'"],
          objectSrc: ["'none'"],
          mediaSrc: ["'self'", "blob:"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: production ? [] : null,
        },
      },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
      strictTransportSecurity: production
        ? { maxAge: 31536000, includeSubDomains: false }
        : false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use((req, res, next) => {
    res.set(
      "Permissions-Policy",
      "camera=(self), microphone=(self), geolocation=(self), payment=()",
    );
    next();
  });
  const limit = (n, windowMs) =>
    rateLimit({
      windowMs,
      limit: n,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: {
        error: "تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.",
      },
    });
  app.use("/api", limit(180, 60000));
  app.use("/api", (req, res, next) => {
    res.set("X-Robots-Tag", "noindex, nofollow");
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const requestOrigin = req.get("Origin");
    if (
      (requestOrigin && requestOrigin !== origin) ||
      req.get("Sec-Fetch-Site") === "cross-site"
    )
      return res.status(403).json({ error: "مبدأ درخواست مجاز نیست." });
    if (req.method === "PUT" && req.path === "/professional/identity/video" && req.is(["video/webm", "video/mp4"]))
      return next();
    if (!req.is("application/json"))
      return res
        .status(415)
        .json({ error: "درخواست باید با فرمت JSON ارسال شود." });
    next();
  });
  app.use("/api/bookings", limit(30, 60000));
  app.use("/api/payments", limit(30, 60000));
  app.use("/api/wallet", limit(30, 60000));
}

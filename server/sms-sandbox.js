import { randomInt, randomUUID } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { latinDigits } from "../shared/location.js";

const TEST_ID = "0000000019";
const lifetime = 5 * 60_000;

export function installSmsSandbox(app, enabled) {
  if (!enabled) return () => true;
  const challenges = new Map();
  const sandboxRequest = (req) =>
    !req.get("X-Forwarded-For") && !req.get("Forwarded");
  const limit = rateLimit({
    windowMs: 5 * 60_000,
    limit: 8,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "درخواست کد زیاد است. چند دقیقه دیگر دوباره تلاش کنید." },
  });
  app.post("/api/auth/sms/sandbox", limit, (req, res) => {
    if (!sandboxRequest(req)) return res.sendStatus(404);
    const { role, purpose } = req.body ?? {};
    const phone = latinDigits(req.body?.phone).trim();
    if (
      !/^09\d{9}$/.test(phone) ||
      !["customer", "professional"].includes(role) ||
      !["login", "register"].includes(purpose) ||
      latinDigits(req.body?.nationalId).trim() !== TEST_ID
    ) {
      return res
        .status(400)
        .json({ error: "شماره موبایل و کد ملی نمونه را بررسی کنید." });
    }
    const key = `${phone}:${role}:${purpose}`;
    const now = Date.now();
    for (const [id, item] of challenges) {
      if (item.expiresAt <= now) challenges.delete(id);
    }
    if (challenges.get(key)?.sentAt > now - 15_000)
      return res
        .status(429)
        .json({ error: "برای ارسال دوباره کد، ۱۵ ثانیه صبر کنید." });
    const challenge = {
      id: randomUUID(),
      code: String(randomInt(100000, 1000000)),
      expiresAt: now + lifetime,
      sentAt: now,
      attempts: 0,
    };
    challenges.set(key, challenge);
    res.json({
      challengeId: challenge.id,
      sandboxCode: challenge.code,
      expiresAt: challenge.expiresAt,
    });
  });
  return (req, res, { phone, role, purpose }) => {
    const key = `${phone}:${role}:${purpose}`;
    const challenge = challenges.get(key);
    if (
      sandboxRequest(req) &&
      challenge &&
      challenge.id === req.body?.challengeId &&
      challenge.expiresAt > Date.now()
    ) {
      if (challenge.code === latinDigits(req.body?.smsCode).trim()) {
        challenges.delete(key);
        return true;
      }
      if (++challenge.attempts >= 5) challenges.delete(key);
    }
    res
      .status(400)
      .json({ error: "کد آزمایشی نادرست، استفاده‌شده یا منقضی است." });
    return false;
  };
}

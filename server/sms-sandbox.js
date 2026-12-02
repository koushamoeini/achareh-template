import { randomInt, randomUUID } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { latinDigits } from "../shared/location.js";

const TEST_ID = "0000000019";
const lifetime = 5 * 60_000;

export function installSmsSandbox(
  app,
  { local, customerSignup, specialistSignup },
) {
  if (!local && !customerSignup && !specialistSignup) return () => true;
  const challenges = new Map();
  const sandboxRequest = (req) =>
    !req.get("X-Forwarded-For") && !req.get("Forwarded");
  const isCustomerSignup = ({ role, purpose }) =>
    role === "customer" && purpose === "register";
  const isSpecialistSignup = ({ role, purpose }) =>
    role === "professional" && purpose === "register";
  const enabledSignup = (flow) =>
    (customerSignup && isCustomerSignup(flow)) ||
    (specialistSignup && isSpecialistSignup(flow));
  const limit = rateLimit({
    windowMs: 5 * 60_000,
    limit: 8,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "درخواست کد زیاد است. چند دقیقه دیگر دوباره تلاش کنید." },
  });
  app.post("/api/auth/sms/sandbox", limit, (req, res) => {
    const { role, purpose } = req.body ?? {};
    const signup = enabledSignup({ role, purpose });
    if (!signup && !(local && sandboxRequest(req)))
      return res.status(404).json({ error: "پیامک آزمایشی در دسترس نیست." });
    const phone = latinDigits(req.body?.phone).trim();
    if (
      !/^09\d{9}$/.test(phone) ||
      !["customer", "professional"].includes(role) ||
      !["login", "register"].includes(purpose) ||
      (!signup &&
        purpose !== "register" &&
        latinDigits(req.body?.nationalId).trim() !== TEST_ID)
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
  function verify(req, res, { phone, role, purpose }, consume = true) {
    const publicSignup = enabledSignup({ role, purpose });
    if (!publicSignup && !local) return true;
    const key = `${phone}:${role}:${purpose}`;
    const challenge = challenges.get(key);
    if (
      (publicSignup || sandboxRequest(req)) &&
      challenge &&
      challenge.id === req.body?.challengeId &&
      challenge.expiresAt > Date.now()
    ) {
      if (challenge.code === latinDigits(req.body?.smsCode).trim()) {
        if (
          consume &&
          specialistSignup &&
          isSpecialistSignup({ role, purpose }) &&
          !challenge.confirmed
        ) {
          res.status(400).json({ error: "ابتدا کد پیامک را تأیید کنید." });
          return false;
        }
        if (consume) challenges.delete(key);
        else challenge.confirmed = true;
        return true;
      }
      if (++challenge.attempts >= 5) challenges.delete(key);
    }
    res
      .status(400)
      .json({ error: "کد آزمایشی نادرست، استفاده‌شده یا منقضی است." });
    return false;
  }
  if (specialistSignup)
    app.post("/api/auth/sms/confirm-specialist", limit, (req, res) => {
      const phone = latinDigits(req.body?.phone).trim();
      if (
        verify(
          req,
          res,
          { phone, role: "professional", purpose: "register" },
          false,
        )
      )
        res.json({ ok: true });
    });
  return verify;
}

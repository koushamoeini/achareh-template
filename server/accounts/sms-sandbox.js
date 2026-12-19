import { randomInt, randomUUID } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { latinDigits } from "../../shared/location.js";

const TEST_ID = "0000000019";
const lifetime = 5 * 60_000;

export function installSmsSandbox(
  app,
  { local, customerSignup, specialistSignup, checkNationalId },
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
          (!challenge.confirmed ||
            !challenge.nationalId ||
            challenge.nationalId !== latinDigits(req.body?.nationalId).trim())
        ) {
          res
            .status(400)
            .json({ error: "ابتدا کد پیامک و کد ملی را تأیید کنید." });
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
  if (specialistSignup)
    app.post("/api/auth/sms/confirm-national-id", limit, async (req, res) => {
      const phone = latinDigits(req.body?.phone).trim();
      const nationalId = latinDigits(req.body?.nationalId).trim();
      const challenge = challenges.get(`${phone}:professional:register`);
      if (
        !challenge?.confirmed ||
        challenge.id !== req.body?.challengeId ||
        challenge.expiresAt <= Date.now()
      )
        return res.status(400).json({ error: "ابتدا کد پیامک را تأیید کنید." });
      if (!/^\d{10}$/.test(nationalId))
        return res
          .status(400)
          .json({ error: "کد ملی خود را به‌صورت ۱۰ رقم وارد کنید." });
      if (challenge.nationalId)
        return challenge.nationalId === nationalId
          ? res.json({ ok: true })
          : res.status(409).json({ error: "کد ملی این مرحله تأیید شده است." });
      if (challenge.checking)
        return res.status(409).json({ error: "استعلام در حال انجام است." });
      challenge.checking = true;
      try {
        const result = await checkNationalId(phone, nationalId);
        if (result === "limited")
          return res
            .status(429)
            .json({
              error:
                "بین استعلام‌ها ۳۰ ثانیه صبر کنید. حداکثر ۳ استعلام در ۲۴ ساعت مجاز است.",
            });
        if (result !== "matched")
          return res
            .status(400)
            .json({ error: "کد ملی با مالک شمارهٔ موبایل مطابق نیست." });
        challenge.nationalId = nationalId;
        return res.json({ ok: true });
      } catch {
        return res
          .status(503)
          .json({
            error: "استعلام هویت در دسترس نیست. کمی بعد دوباره تلاش کنید.",
          });
      } finally {
        challenge.checking = false;
      }
    });
  return verify;
}

// Sandbox only: there is intentionally no live-money switch in this portfolio.
const endpoint = "https://sandbox.zarinpal.com";
export function createZarinpal({
  merchantId = "00000000-0000-4000-8000-000000000001",
  fetchImpl = fetch,
} = {}) {
  async function send(method, body) {
    const response = await fetchImpl(
      `${endpoint}/pg/v4/payment/${method}.json`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ merchant_id: merchantId, ...body }),
        signal: AbortSignal.timeout(15000),
      },
    );
    const result = await response.json();
    // The sandbox returns unpaid verification as HTTP 401 with errors.code=-51.
    // Treat only this documented definitive failure as unpaid; network/config
    // failures remain unverified so an existing payment can be checked again.
    if (method === "verify" && result.errors?.code === -51)
      return { code: -51 };
    if (!response.ok || !result.data)
      throw new Error(
        "درگاه زرین‌پال پاسخ معتبر نداد. کمی بعد دوباره تلاش کنید.",
      );
    return result.data;
  }
  return {
    async request({ amountToman, callbackUrl, description }) {
      const data = await send("request", {
        amount: amountToman * 10,
        currency: "IRR",
        callback_url: callbackUrl,
        description,
      });
      if (
        data.code !== 100 ||
        typeof data.authority !== "string" ||
        !/^S[a-zA-Z0-9]{20,60}$/.test(data.authority)
      )
        throw new Error("ساخت پرداخت آزمایشی ممکن نشد.");
      return {
        authority: data.authority,
        url: `${endpoint}/pg/StartPay/${data.authority}`,
      };
    },
    async verify({ authority, amountToman }) {
      const data = await send("verify", {
        authority,
        amount: amountToman * 10,
      });
      if (data.code === -51) return { paid: false };
      if (![100, 101].includes(data.code))
        throw new Error("پاسخ تأیید درگاه قابل اعتبارسنجی نیست.");
      if (data.ref_id == null) throw new Error("شماره مرجع پرداخت دریافت نشد.");
      return { paid: true, refId: String(data.ref_id) };
    },
  };
}

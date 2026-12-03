import React, { useEffect, useState } from "react";
import { api, digits, fa, money } from "../shared/lib";
import { Icon } from "../shared/ui";
const statuses = {
  requesting: "در حال اتصال",
  pending: "منتظر پرداخت",
  paid: "پرداخت موفق",
  cancelled: "انصراف از پرداخت",
  failed: "پرداخت ناموفق",
};
const results = {
  paid: "پرداخت تأیید شد. موجودی در فهرست زیر به‌روز شده است.",
  cancelled: "از پرداخت انصراف دادید؛ مبلغی به موجودی اضافه نشد.",
  failed: "پرداخت انجام نشد.",
  invalid: "اطلاعات بازگشت از درگاه معتبر نیست.",
  unverified:
    "تأیید پرداخت هنوز ممکن نشده است. از گزینه ادامه پرداخت دوباره به درگاه برگردید.",
};
export default function SpecialistWallet() {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [amount, setAmount] = useState("100000"),
    [attempt, setAttempt] = useState(0);
  const result =
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("payment");
  useEffect(() => {
    const controller = new AbortController();
    api("/professional/wallet", { signal: controller.signal })
      .then(setData)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [attempt]);
  async function topup(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const payment = await api("/professional/wallet/topups", {
        method: "POST",
        body: JSON.stringify({ amount: Number(digits(amount)) }),
      });
      window.location.assign(payment.url);
    } catch (e) {
      setError(e.message);
      setAttempt((a) => a + 1);
      setBusy(false);
    }
  }
  return (
    <div className="specialist-wallet">
      <p className="wallet-sandbox-note">
        <Icon name="Info" size={20} />
        این کیف پول آزمایشی است. شارژ از سندباکس زرین‌پال انجام می‌شود و وجه
        واقعی یا امکان برداشت ندارد.
      </p>
      {results[result] && <p role="status">{results[result]}</p>}
      {error && (
        <div role="alert">
          <p className="error">{error}</p>
          {!data && (
            <button
              className="button secondary"
              onClick={() => {
                setError("");
                setAttempt((a) => a + 1);
              }}
            >
              تلاش دوباره
            </button>
          )}
        </div>
      )}
      {!data ? (
        !error && <p role="status">در حال دریافت کیف پول…</p>
      ) : (
        <>
          <div className="wallet-top-grid">
            <section className="wallet-balance-card">
              <Icon name="Wallet" size={31} />
              <span>موجودی آزمایشی</span>
              <strong>{money(data.balance)}</strong>
              <small>بدون اتصال به حساب بانکی</small>
            </section>
            <form className="workspace-form wallet-topup" onSubmit={topup}>
              <h2>افزایش موجودی آزمایشی</h2>
              <label>
                مبلغ به تومان
                <input
                  inputMode="numeric"
                  dir="ltr"
                  value={amount}
                  onChange={(e) => setAmount(digits(e.target.value))}
                  required
                  pattern="[0-9]+"
                  maxLength={7}
                />
              </label>
              <div className="wallet-presets">
                {[50000, 100000, 200000].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={Number(amount) === n}
                    onClick={() => setAmount(String(n))}
                  >
                    {fa(n)}
                  </button>
                ))}
              </div>
              <small>حداقل ۱۰ هزار و حداکثر ۵ میلیون تومان</small>
              <button className="button primary" disabled={busy}>
                {busy ? "در حال اتصال…" : "ورود به درگاه آزمایشی"}
              </button>
            </form>
          </div>
          <section className="wallet-history">
            <div className="dashboard-section-title">
              <h2>تاریخچه تراکنش‌ها</h2>
              <button
                className="text-link"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setAttempt((a) => a + 1);
                }}
              >
                به‌روزرسانی
              </button>
            </div>
            {data.transactions.length === 0 && !data.charges?.length ? (
              <div className="dashboard-empty-state">
                <span>
                  <Icon name="ReceiptText" size={28} />
                </span>
                <h3>هنوز تراکنشی ندارید</h3>
                <p>شارژهای کیف پول و نتیجه پرداختشان اینجا ثبت می‌شود.</p>
              </div>
            ) : (
              <ul className="wallet-transactions">
                {(data.charges || []).map((charge) => (
                  <li key={charge.id}>
                    <div>
                      <strong>− {money(charge.amount)}</strong>
                      <small>شروع گفتگو · {charge.title}</small>
                      <small>
                        {new Date(charge.createdAt).toLocaleString("fa-IR", {
                          timeZone: "Asia/Tehran",
                        })}
                      </small>
                    </div>
                    <span className="dashboard-status">کسر از کیف پول</span>
                  </li>
                ))}
                {data.transactions.map((t) => (
                  <li key={t.id}>
                    <div>
                      <strong>{money(t.amount)}</strong>
                      <small>
                        {new Date(t.createdAt).toLocaleString("fa-IR", {
                          timeZone: "Asia/Tehran",
                        })}
                      </small>
                      {t.reference && (
                        <small>شماره پیگیری: {t.reference}</small>
                      )}
                    </div>
                    <div>
                      <span
                        className={`dashboard-status wallet-status-${t.status}`}
                      >
                        {statuses[t.status]}
                      </span>
                      {t.url && (
                        <a className="text-link" href={t.url}>
                          ادامه پرداخت
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

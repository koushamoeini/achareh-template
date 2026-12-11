import React, { useEffect, useState } from "react";
import { Breadcrumb, Empty, Icon, Loading } from "../shared/ui";
import { useAuth } from "../account/Auth";
import { BookingReview } from "../work/WorkWorkspace";
import {
  api,
  dayLabel,
  fa,
  money,
  readSaved,
  savedToken,
  writeSaved,
} from "../shared/lib";
export default function Orders({ result = false, params, embedded = false }) {
  const { user, logout } = useAuth();
  const [orders, setOrders] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(null),
    [filter, setFilter] = useState("all"),
    [cancelId, setCancelId] = useState(null),
    [copied, setCopied] = useState(null);
  async function load() {
    setLoading(true);
    setError("");
    let sessionOrders = [];
    try {
      sessionOrders = await api("/orders");
    } catch (e) {
      setError(e.message);
    }
    const refs = user
      ? readSaved("khaneyar-orders", []).filter((x) => x.token)
      : [];
    const results = await Promise.allSettled(
      refs.slice(0, 30).map(async (x) => {
        await api(`/bookings/${x.id}/claim`, {
          method: "POST",
          body: "{}",
          token: x.token,
        });
        const order = await api(`/bookings/${x.id}`, { token: x.token });
        writeSaved(
          "khaneyar-orders",
          readSaved("khaneyar-orders", []).map((saved) =>
            saved.id === x.id ? { id: saved.id } : saved,
          ),
        );
        return order;
      }),
    );
    const all = [
      ...sessionOrders,
      ...results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : [])),
    ];
    setOrders([...new Map(all.map((x) => [x.id, x])).values()]);
    if (results.some((r) => r.status === "rejected"))
      setError(
        "دریافت بعضی سفارش‌ها ممکن نشد. اتصال را بررسی و دوباره تلاش کنید.",
      );
    setLoading(false);
  }
  useEffect(() => {
    load();
  }, [user?.id]);
  async function pay(id) {
    setBusy(id);
    setError("");
    try {
      const r = await api(`/bookings/${id}/payments`, {
        method: "POST",
        token: savedToken(id),
      });
      window.location.assign(r.url);
    } catch (e) {
      setError(e.message);
      setBusy(null);
    }
  }
  async function cancel(id) {
    setBusy(id);
    try {
      await api(`/bookings/${id}/cancel`, {
        method: "POST",
        token: savedToken(id),
      });
      setCancelId(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }
  const requested = orders.find((x) => x.id === params.get("order")),
    paid = requested?.status === "paid";
  const filtered = orders.filter(
    (x) => filter === "all" || x.status === filter,
  );
  const state = params.get("state");
  return (
    <div
      className={
        embedded
          ? "orders-page dashboard-history"
          : "container page-content orders-page"
      }
    >
      {!embedded && (
        <Breadcrumb items={[[result ? "نتیجه پرداخت" : "سفارش‌های من"]]} />
      )}
      {result && (
        <div
          className={`payment-result ${paid ? "payment-success" : "payment-warning"}`}
        >
          <Icon name={paid ? "CheckCircle2" : "AlertCircle"} size={42} />
          <h1>
            {loading
              ? "در حال بررسی نتیجه پرداخت…"
              : paid
                ? "پرداخت آزمایشی تأیید شد"
                : state === "unverified"
                  ? "تأیید پرداخت هنوز کامل نشده"
                  : state === "cancelled"
                    ? "از پرداخت انصراف دادید"
                    : "پرداخت تأیید نشده است"}
          </h1>
          <p>
            {paid
              ? "رسید شما ثبت شد. جزئیات تراکنش و سفارش را پایین ببینید."
              : state === "unverified"
                ? "تأیید پرداخت کامل نشده است. در سفارش زیر، «بررسی دوباره پرداخت» را بزنید؛ نیازی به پرداخت مجدد نیست."
                : "هیچ پرداختی صرفاً با بازگشت به این صفحه موفق محسوب نمی‌شود. می‌توانید از سفارش زیر دوباره اقدام کنید."}
          </p>
          {!loading && !requested && (
            <p>
              این سفارش در این مرورگر در دسترس نیست. از مرورگری که سفارش را ثبت
              کردید استفاده کنید.
            </p>
          )}
        </div>
      )}
      <div className="page-title">
        <div>
          {!embedded && <h1>سفارش‌های من</h1>}
          <p>سفارش‌های نشست خصوصی شما · {fa(orders.length)} سفارش</p>
        </div>
        <button className="button secondary" onClick={load} disabled={loading}>
          <Icon name="ClipboardList" size={17} /> به‌روزرسانی
        </button>
      </div>
      <div className="orders-tabs">
        {!user && (
          <a className="text-link" href="/account?next=%2Forders">
            ورود به حساب برای مشاهده سفارش‌ها
          </a>
        )}
        {[
          ["all", "همه سفارش‌ها"],
          ["awaiting_payment", "در انتظار پرداخت"],
          ["paid", "پرداخت‌شده"],
          ["cancelled", "لغوشده"],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={filter === id ? "active" : ""}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p className="error error-box" role="alert">
          {error}
        </p>
      )}
      {loading ? (
        <Loading />
      ) : filtered.length ? (
        <div className="order-list">
          {filtered.map((order) => (
            <details
              className={`order-card ${order.id === params.get("order") ? "highlight-order" : ""}`}
              key={order.id}
              open={order.id === params.get("order") || undefined}
            >
              <summary className="order-top">
                <span>
                  <Icon name="ClipboardList" size={18} />
                  {order.serviceName}
                </span>
                <span className={`status-badge status-${order.status}`}>
                  {order.status === "paid"
                    ? "رزرو آزمایشی پرداخت شد"
                    : order.status === "cancelled"
                      ? "لغو شده"
                      : "در انتظار پیش‌پرداخت"}
                </span>
                <Icon name="ChevronDown" size={16} />
              </summary>
              <dl className="order-info">
                <div>
                  <dt>زمان انتخاب‌شده</dt>
                  <dd>
                    {dayLabel(order.date)} · <bdi>{order.slot}</bdi>
                  </dd>
                </div>
                <div>
                  <dt>نشانی</dt>
                  <dd>
                    {order.city}، {order.address}
                    {order.location && (
                      <>
                        <br />
                        <a
                          className="order-map-link"
                          href={`https://www.openstreetmap.org/?mlat=${order.location.latitude}&mlon=${order.location.longitude}#map=17/${order.location.latitude}/${order.location.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Icon name="MapPin" size={15} /> مشاهده موقعیت روی
                          نقشه
                        </a>
                      </>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>برآورد کل</dt>
                  <dd>{money(order.total)}</dd>
                </div>
                <div>
                  <dt>پیش‌پرداخت</dt>
                  <dd>{money(order.deposit)}</dd>
                </div>
              </dl>
              <div className="order-reference">
                <span>
                  شماره سفارش <code>{order.id}</code>
                </span>
                <button
                  aria-label="کپی شماره سفارش"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(order.id);
                      setCopied(order.id);
                    } catch {
                      setError(
                        "کپی ممکن نشد؛ شماره سفارش را دستی انتخاب کنید.",
                      );
                    }
                  }}
                >
                  <Icon
                    name={copied === order.id ? "CheckCheck" : "Copy"}
                    size={16}
                  />
                  {copied === order.id ? "کپی شد" : ""}
                </button>
              </div>
              {order.status === "paid" && (
                <div className="paid-receipt">
                  <Icon name="ReceiptText" size={21} />
                  <div>
                    <strong>رسید پرداخت سندباکس زرین‌پال</strong>
                    <span>
                      کد مرجع: <bdi>{order.payment?.ref_id}</bdi> · مبلغ:{" "}
                      {money(order.deposit)}
                    </span>
                  </div>
                  <button className="text-link" onClick={() => window.print()}>
                    چاپ رسید
                  </button>
                </div>
              )}
              {user?.role === "customer" && order.status === "paid" && (
                <BookingReview id={order.id} />
              )}
              {order.status === "awaiting_payment" && (
                <div className="order-actions">
                  {cancelId === order.id ? (
                    <>
                      <span>این سفارش لغو شود؟</span>
                      <button
                        className="button danger"
                        disabled={busy === order.id}
                        onClick={() => cancel(order.id)}
                      >
                        بله، لغو شود
                      </button>
                      <button
                        className="button secondary"
                        onClick={() => setCancelId(null)}
                      >
                        انصراف
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="button primary"
                        disabled={busy === order.id}
                        onClick={() => pay(order.id)}
                      >
                        {busy === order.id
                          ? "در حال اتصال…"
                          : "پرداخت با زرین‌پال"}
                        <Icon name="ArrowLeft" size={17} />
                      </button>
                      {order.payment?.status === "pending" &&
                        order.payment.authority && (
                          <a
                            className="text-link"
                            href={`/api/payments/callback?Authority=${encodeURIComponent(order.payment.authority)}&Status=OK`}
                          >
                            بررسی دوباره پرداخت
                          </a>
                        )}
                      <button
                        className="text-link muted"
                        onClick={() => setCancelId(order.id)}
                      >
                        لغو سفارش
                      </button>
                    </>
                  )}
                </div>
              )}
            </details>
          ))}
        </div>
      ) : (
        <Empty
          icon="ClipboardList"
          title={
            orders.length
              ? "سفارشی در این بخش نیست"
              : "هنوز سفارشی ثبت نکرده‌اید"
          }
        >
          <p>
            بعد از انتخاب خدمت و ثبت درخواست، سفارش و رسیدتان اینجا قرار
            می‌گیرد.
          </p>
          <a href="/services" className="button primary">
            پیدا کردن خدمت <Icon name="ArrowLeft" size={17} />
          </a>
        </Empty>
      )}
      {!embedded && (
        <div className="notice orders-privacy">
          <Icon name="ShieldCheck" size={20} />
          <div>
            <p>
              سفارش‌ها و نشانی‌های شما به حسابتان متصل‌اند. برای استفاده در
              دستگاه دیگر، با شماره موبایل و رمز عبور وارد شوید.
            </p>
            <button
              className="text-link"
              onClick={async () => {
                try {
                  if (user) await logout();
                  else
                    await api("/session/logout", {
                      method: "POST",
                      body: "{}",
                    });
                  writeSaved("khaneyar-orders", []);
                  setOrders([]);
                } catch (e) {
                  setError(e.message);
                }
              }}
            >
              پایان نشست و خروج از سفارش‌ها
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

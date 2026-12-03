import { servicePath } from "../../../shared/service-routes";
import React, { useEffect, useState } from "react";
import { Breadcrumb, Empty, Icon } from "../shared/ui";
import { useAuth } from "../account/Auth";
import { Loading } from "../shared/ui";
import { useLocation } from "../location/Location";
import { parseLocation } from "../../../shared/location";
import HomeIllustration, { illustrationFor } from "../catalog/HomeIllustration";
import SpecialtyIllustration, {
  specialtyArtwork,
} from "../catalog/SpecialtyIllustration";
import {
  api,
  dayLabel,
  digits,
  fa,
  money,
  navigate,
  saveOrder,
  today,
} from "../shared/lib";
function CheckoutForm({ service: s, catalog, city: currentCity, setCity }) {
  const { user } = useAuth();
  const [step, setStep] = useState(1),
    [quantity, setQuantity] = useState(1),
    [date, setDate] = useState(""),
    [slot, setSlot] = useState("09:00-12:00"),
    [contact, setContact] = useState({
      name: user?.name || "",
      phone: user?.phone || "",
      address: "",
    }),
    [couponInput, setCouponInput] = useState(""),
    [coupon, setCoupon] = useState(""),
    [pricing, setPricing] = useState(null),
    [quoteBusy, setQuoteBusy] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [couponError, setCouponError] = useState(""),
    [created, setCreated] = useState(null),
    [agreed, setAgreed] = useState(false);
  const { active, openPicker } = useLocation();
  const [snapshot, setSnapshot] = useState(null);
  const delivery = created && snapshot ? snapshot : active;
  const city = delivery?.city || currentCity;
  const point = delivery
    ? { latitude: delivery.latitude, longitude: delivery.longitude }
    : null;
  const address = {
    street: delivery?.street || "",
    plaque: delivery?.plaque || "",
    unit: delivery?.unit || "",
    postalCode: delivery?.postalCode || "",
  };
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${today()}T12:00:00`);
    d.setDate(d.getDate() + i + 1);
    return d.toLocaleDateString("en-CA");
  });
  useEffect(() => {
    if (!s) return;
    const controller = new AbortController();
    setQuoteBusy(true);
    api("/quote", {
      method: "POST",
      signal: controller.signal,
      body: JSON.stringify({ service: s.id, quantity, coupon }),
    })
      .then((p) => {
        setPricing(p);
        setError("");
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setQuoteBusy(false);
      });
    return () => controller.abort();
  }, [s?.id, quantity, coupon]);
  if (!s)
    return (
      <Empty title="خدمت انتخاب‌شده پیدا نشد">
        <a href="/services">بازگشت به خدمات</a>
      </Empty>
    );
  async function applyCoupon(e) {
    e.preventDefault();
    setCouponError("");
    try {
      const result = await api("/quote", {
        method: "POST",
        body: JSON.stringify({ service: s.id, quantity, coupon: couponInput }),
      });
      setCoupon(result.coupon);
      setPricing(result);
    } catch (e) {
      setCouponError(e.message);
    }
  }
  async function finish(pay) {
    setBusy(true);
    setError("");
    try {
      let order = created;
      if (!order) {
        parseLocation({ city, ...address, ...point });
        setSnapshot({ ...delivery });
        order = await api("/bookings", {
          method: "POST",
          body: JSON.stringify({
            ...contact,
            phone: digits(contact.phone),
            service: s.id,
            city,
            date,
            slot,
            quantity,
            coupon,
            ...address,
            ...point,
            address: `${address.street}، پلاک ${address.plaque}${address.unit ? `، واحد ${address.unit}` : ""}`,
          }),
        });
        setCreated(order);
      }
      if (!saveOrder(order))
        throw Error(
          "ذخیره سفارش در مرورگر ممکن نشد. دسترسی ذخیره‌سازی مرورگر را فعال کنید.",
        );
      if (pay) {
        const result = await api(`/bookings/${order.id}/payments`, {
          method: "POST",
          token: order.token,
        });
        window.location.assign(result.url);
      } else navigate(`/orders?order=${order.id}`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="container page-content checkout-page">
      <Breadcrumb items={[[s.name, servicePath(s.id)], ["ثبت سفارش"]]} />
      <div className="page-title">
        <div>
          <h1>رزرو {s.name}</h1>
          <p>
            جزئیات را مشخص کنید؛ قبل از پرداخت، همه‌چیز را یک‌بار مرور می‌کنیم.
          </p>
        </div>
        <a className="text-link" href={servicePath(s.id)}>
          <Icon name="ArrowRight" size={16} /> بازگشت به خدمت
        </a>
      </div>
      <ol className="checkout-steps">
        {["جزئیات و زمان", "نشانی و تماس", "بازبینی و پرداخت"].map(
          (text, i) => (
            <li
              key={text}
              className={
                step === i + 1 ? "current" : step > i + 1 ? "completed" : ""
              }
              aria-current={step === i + 1 ? "step" : undefined}
            >
              <span>
                {step > i + 1 ? <Icon name="Check" size={17} /> : fa(i + 1)}
              </span>
              {text}
            </li>
          ),
        )}
      </ol>
      <div className="checkout-layout">
        <div className="checkout-panel">
          {step === 1 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!date) {
                  setError("روز مراجعه را انتخاب کنید.");
                  return;
                }
                setError("");
                setStep(2);
              }}
            >
              <h2>برای چه زمانی نیاز دارید؟</h2>
              <p className="muted">بازه زمانی، زمان شروع مراجعه است.</p>
              <div className="form-group">
                <label htmlFor="booking-city">شهر دریافت خدمات</label>
                <select
                  id="booking-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                >
                  {catalog.cities.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <fieldset>
                <legend>روز مراجعه</legend>
                <div className="date-options">
                  {days.map((d) => (
                    <label key={d} className={date === d ? "chosen" : ""}>
                      <input
                        type="radio"
                        name="day"
                        value={d}
                        checked={date === d}
                        onChange={() => setDate(d)}
                        required
                      />
                      <span>{dayLabel(d).split(" ")[0]}</span>
                      <strong>
                        {new Date(`${d}T12:00:00`).toLocaleDateString("fa-IR", {
                          month: "short",
                          day: "numeric",
                        })}
                      </strong>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend>بازه مراجعه</legend>
                <div className="slot-options">
                  {catalog.timeSlots.map((x, i) => (
                    <label key={x} className={slot === x ? "chosen" : ""}>
                      <input
                        type="radio"
                        name="slot"
                        value={x}
                        checked={slot === x}
                        onChange={() => setSlot(x)}
                      />
                      {["۹ تا ۱۲", "۱۲ تا ۱۵", "۱۵ تا ۱۸"][i]}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="quantity-row">
                <div>
                  <strong>تعداد {s.unit}</strong>
                  <p>قیمت پایه برای هر {s.unit} محاسبه می‌شود.</p>
                </div>
                <div className="quantity-control">
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.min(5, quantity + 1))}
                    disabled={quantity === 5}
                    aria-label="افزایش تعداد"
                  >
                    <Icon name="Plus" size={16} />
                  </button>
                  <output>{fa(quantity)}</output>
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={quantity === 1}
                    aria-label="کاهش تعداد"
                  >
                    <Icon name="Minus" size={16} />
                  </button>
                </div>
              </div>
              <div className="form-actions">
                <button className="button primary" type="submit">
                  ادامه؛ نشانی و تماس <Icon name="ArrowLeft" size={17} />
                </button>
              </div>
            </form>
          )}
          {step === 2 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  parseLocation({ city, ...address, ...point });
                } catch (err) {
                  setError(err.message);
                  return;
                }
                setError("");
                setStep(3);
              }}
            >
              <h2>کجا خدمت را دریافت می‌کنید؟</h2>
              <p className="muted">
                نقطه دقیق روی نقشه و جزئیات نشانی را مشخص کنید.
              </p>
              <section className="checkout-delivery-card">
                <div className="delivery-card-top">
                  <span>
                    <Icon name="MapPin" size={21} />
                    <strong>{delivery?.title || "نشانی دریافت خدمت"}</strong>
                  </span>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => openPicker()}
                  >
                    {delivery ? "تغییر نشانی" : "انتخاب نشانی روی نقشه"}
                  </button>
                </div>
                {delivery ? (
                  <>
                    <p>
                      {delivery.city}، {delivery.street}
                    </p>
                    <div className="delivery-address-parts">
                      <span>پلاک {delivery.plaque}</span>
                      {delivery.unit && <span>واحد {delivery.unit}</span>}
                      {delivery.postalCode && (
                        <span>کد پستی {delivery.postalCode}</span>
                      )}
                    </div>
                    <span className="map-selected">
                      <Icon name="CheckCircle2" size={16} /> موقعیت و نشانی
                      انتخاب‌شده تأیید شده است.
                    </span>
                  </>
                ) : (
                  <div className="delivery-empty">
                    <p>نشانی را از نقشه یا نشانی‌های حسابتان انتخاب کنید.</p>
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => openPicker({ mode: "new" })}
                    >
                      انتخاب موقعیت و تکمیل نشانی{" "}
                      <Icon name="ArrowLeft" size={17} />
                    </button>
                  </div>
                )}
              </section>
              <div className="form-group">
                <label htmlFor="customer-name">نام و نام خانوادگی</label>
                <input
                  id="customer-name"
                  required
                  minLength={3}
                  maxLength={100}
                  autoComplete="name"
                  value={contact.name}
                  onChange={(e) =>
                    setContact({ ...contact, name: e.target.value })
                  }
                  placeholder="نام دریافت‌کننده خدمت"
                />
              </div>
              <div className="form-group">
                <label htmlFor="customer-phone">شماره موبایل</label>
                <input
                  id="customer-phone"
                  required
                  dir="ltr"
                  inputMode="tel"
                  autoComplete="tel"
                  pattern="[0۰٠][9۹٩][0-9۰-۹٠-٩]{9}"
                  value={contact.phone}
                  onChange={(e) =>
                    setContact({ ...contact, phone: e.target.value })
                  }
                  placeholder="09123456789"
                />
                <small>شماره موبایل ۱۱ رقمی با ۰۹ شروع می‌شود.</small>
              </div>
              <div className="form-actions">
                <button
                  className="button secondary"
                  type="button"
                  onClick={() => setStep(1)}
                >
                  مرحله قبل
                </button>
                <button className="button primary" type="submit">
                  ادامه؛ بازبینی سفارش <Icon name="ArrowLeft" size={17} />
                </button>
              </div>
            </form>
          )}
          {step === 3 && (
            <>
              <div className="review-title">
                <h2>همه‌چیز درست است؟</h2>
                {!created && (
                  <button className="text-link" onClick={() => setStep(1)}>
                    ویرایش سفارش
                  </button>
                )}
              </div>
              <dl className="review-list">
                <div>
                  <dt>خدمت</dt>
                  <dd>
                    {s.name} · {fa(quantity)} {s.unit}
                  </dd>
                </div>
                <div>
                  <dt>زمان مراجعه</dt>
                  <dd>
                    {dayLabel(date)} · {slot}
                  </dd>
                </div>
                <div>
                  <dt>دریافت‌کننده</dt>
                  <dd>
                    {contact.name} · <bdi>{contact.phone}</bdi>
                  </dd>
                </div>
                <div>
                  <dt>نشانی</dt>
                  <dd>
                    {city}، {address.street}، پلاک {address.plaque}
                    {address.unit ? `، واحد ${address.unit}` : ""}
                  </dd>
                </div>
              </dl>
              {!created && (
                <form className="coupon-form" onSubmit={applyCoupon}>
                  <label htmlFor="coupon">
                    <Icon name="TicketPercent" size={18} /> کد تخفیف دارید؟
                  </label>
                  <div>
                    <input
                      id="coupon"
                      dir="ltr"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="KHANE10"
                    />
                    <button className="button secondary" type="submit">
                      اعمال کد
                    </button>
                  </div>
                  {couponError && (
                    <p className="error" role="alert">
                      {couponError}
                    </p>
                  )}
                  {coupon && (
                    <p className="coupon-success">
                      <Icon name="Check" size={15} /> کد {coupon} اعمال شد.
                      <button
                        type="button"
                        onClick={() => {
                          setCoupon("");
                          setCouponInput("");
                        }}
                      >
                        حذف
                      </button>
                    </p>
                  )}
                </form>
              )}
              <div className="mobile-order-total">
                <span>
                  پیش‌پرداخت رزرو
                  <br />
                  <small>برآورد کل: {money(pricing?.total || 0)}</small>
                </span>
                <strong>{money(pricing?.deposit || 50000)}</strong>
              </div>
              <div className="gateway-choice">
                <span className="zarinpal-mark">Z</span>
                <div>
                  <strong>پیش‌پرداخت با زرین‌پال</strong>
                  <p>محیط سندباکس · بدون برداشت پول واقعی</p>
                </div>
                <Icon name="CheckCircle2" size={22} />
              </div>
              <div className="notice">
                <Icon name="Info" size={19} />
                <p>
                  فقط {money(pricing?.deposit || 50000)} برای رزرو به‌صورت
                  آزمایشی پرداخت می‌کنید. باقی‌مانده هزینه در خلاصه سفارش مشخص
                  است. این نسخه اعزام متخصص ندارد.
                </p>
              </div>
              <label className="terms-check">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                />
                <span>
                  <a href="/terms" target="_blank" rel="noreferrer">
                    شرایط سفارش
                  </a>{" "}
                  و آزمایشی‌بودن پرداخت را می‌پذیرم.
                </span>
              </label>
              <div className="form-actions">
                <button
                  className="button secondary"
                  disabled={busy || !!created}
                  onClick={() => setStep(2)}
                >
                  مرحله قبل
                </button>
                <button
                  className="button primary"
                  disabled={!agreed || busy || quoteBusy || !pricing}
                  onClick={() => finish(true)}
                >
                  {busy ? (
                    <>
                      <Icon name="LoaderCircle" className="spin" size={18} /> در
                      حال اتصال…
                    </>
                  ) : (
                    <>
                      پرداخت {money(pricing?.deposit || 50000)}{" "}
                      <Icon name="ArrowLeft" size={17} />
                    </>
                  )}
                </button>
              </div>
              {created && (
                <button
                  className="text-link save-for-later"
                  disabled={busy}
                  onClick={() => finish(false)}
                >
                  سفارش ثبت شده؛ پرداخت را بعداً انجام می‌دهم
                </button>
              )}
            </>
          )}
          {error && (
            <p className="error error-box" role="alert">
              {error}
            </p>
          )}
        </div>
        <aside className="checkout-receipt">
          <div className="receipt-service">
            <div className="receipt-service-art">
              {illustrationFor(s.id) ? (
                <HomeIllustration name={illustrationFor(s.id)} />
              ) : specialtyArtwork(s) ? (
                <SpecialtyIllustration service={s} />
              ) : (
                <Icon name={s.icon} size={28} />
              )}
            </div>
            <div>
              <strong>{s.name}</strong>
              <span>{city}</span>
            </div>
          </div>
          <h2>خلاصه هزینه</h2>
          {quoteBusy ? (
            <p className="muted" role="status">
              در حال محاسبه…
            </p>
          ) : pricing ? (
            <>
              <dl className="cost-list">
                <div>
                  <dt>{fa(quantity)} × هزینه پایه</dt>
                  <dd>{money(pricing.subtotal)}</dd>
                </div>
                {pricing.discount > 0 && (
                  <div className="discount">
                    <dt>تخفیف {coupon}</dt>
                    <dd>− {money(pricing.discount)}</dd>
                  </div>
                )}
                <div className="cost-total">
                  <dt>برآورد هزینه خدمت</dt>
                  <dd>{money(pricing.total)}</dd>
                </div>
                <div>
                  <dt>مانده پس از رزرو</dt>
                  <dd>{money(pricing.remaining)}</dd>
                </div>
              </dl>
              <div className="deposit-line">
                <span>پیش‌پرداخت رزرو</span>
                <strong>{money(pricing.deposit)}</strong>
              </div>
            </>
          ) : null}
          <p className="fine-print">
            هزینه قطعات و خدمات خارج از شرح کار در مبلغ پایه نیست. همه مبلغ‌ها
            به تومان است.
          </p>
          <div className="receipt-secure">
            <Icon name="ShieldCheck" size={19} /> اطلاعات کارت فقط در زرین‌پال
            وارد می‌شود.
          </div>
        </aside>
      </div>
    </div>
  );
}
export default function Checkout(props) {
  const { user, loading, error, refresh } = useAuth();
  if (user?.role === "professional")
    return (
      <Empty title="ثبت سفارش با حساب مشتری انجام می‌شود">
        <a href="/account">رفتن به ورود مشتری</a>
      </Empty>
    );
  if (props.service?.pricingPending)
    return (
      <Empty title="تعرفه این تخصص هنوز تعیین نشده است">
        <a href={servicePath(props.service.id)}>بازگشت به جزئیات تخصص</a>
      </Empty>
    );
  if (loading) return <Loading />;
  if (!user)
    return (
      <div className="container page-content">
        <Breadcrumb
          items={[
            [
              props.service?.name || "خدمت",
              props.service ? servicePath(props.service.id) : "/services",
            ],
            ["ثبت سفارش"],
          ]}
        />
        <div className="checkout-auth-gate">
          <Icon name="UsersRound" size={38} />
          <h1>برای ثبت سفارش وارد حساب شوید</h1>
          <p>
            با حساب کاربری، سفارش و نشانی شما ذخیره می‌شود و از دستگاه‌های مختلف
            به آن دسترسی دارید.
          </p>
          <a
            className="button primary"
            href={`/account?next=${encodeURIComponent(`/booking/${props.service?.id || ""}`)}`}
          >
            ورود یا ساخت حساب <Icon name="ArrowLeft" size={18} />
          </a>
          <a
            className="text-link"
            href={props.service ? servicePath(props.service.id) : "/services"}
          >
            بازگشت به خدمت
          </a>
          {error && (
            <p className="error" role="alert">
              {error}
              <button onClick={refresh}>تلاش دوباره</button>
            </p>
          )}
        </div>
      </div>
    );
  return <CheckoutForm {...props} />;
}

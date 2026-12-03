import React, { useEffect, useState } from "react";
import { useAuth } from "../account/Auth";
import { api, dayLabel, fa } from "../shared/lib";
import { Loading } from "../shared/ui";

function useOrderList(path, enabled) {
  const [snapshot, setSnapshot] = useState(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    api(path, { signal: controller.signal })
      .then((rows) => {
        if (!controller.signal.aborted) setSnapshot({ version, rows });
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setSnapshot({ version, error: e.message });
      });
    return () => controller.abort();
  }, [path, enabled, version]);
  return {
    result: snapshot?.version === version ? snapshot : null,
    refresh: () => setVersion((v) => v + 1),
  };
}

function OrderSummary({ order }) {
  return (
    <div>
      <strong>{order.serviceName}</strong>
      <p>
        {order.city} · {dayLabel(order.date)} · <bdi>{order.slot}</bdi>
      </p>
      <small>
        شماره سفارش <bdi>{order.id}</bdi>
      </small>
    </div>
  );
}

export function ProfessionalOrders({ userId, embedded = false }) {
  const { result, refresh } = useOrderList("/professional/orders", !!userId);
  const Wrapper = embedded ? "div" : "main";
  return (
    <Wrapper
      className={
        embedded
          ? "assigned-orders dashboard-history"
          : "container page-content assigned-orders"
      }
    >
      <div className="page-title">
        <div>
          {!embedded && <h1>سوابق کارهای من</h1>}
          <p>
            {result?.rows
              ? `${fa(result.rows.length)} ارجاع`
              : "سفارش‌هایی که به حساب شما ارجاع شده‌اند"}
          </p>
        </div>
        <button
          className="button secondary"
          onClick={refresh}
          disabled={!result}
        >
          به‌روزرسانی
        </button>
      </div>
      {!result ? (
        <Loading />
      ) : result.error ? (
        <p role="alert">{result.error}</p>
      ) : result.rows.length === 0 ? (
        <p className="empty-state">هنوز سفارشی به شما ارجاع نشده است.</p>
      ) : (
        <ul className="assigned-order-list">
          {result.rows.map((order) => (
            <li className="account-panel" key={order.assignmentId}>
              <OrderSummary order={order} />
              <span>{order.endedAt ? "ارجاع پایان یافته" : "ارجاع فعال"}</span>
            </li>
          ))}
        </ul>
      )}
    </Wrapper>
  );
}

function AssignmentForm({ order, onSaved }) {
  const { result, refresh } = useOrderList(
    `/admin/orders/${order.id}/candidates`,
    true,
  );
  const [candidate, setCandidate] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function assign(e) {
    e.preventDefault();
    if (
      order.professionalId &&
      !window.confirm("سفارش به متخصص دیگری ارجاع شود؟")
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api(`/admin/orders/${order.id}/assignment`, {
        method: "PUT",
        body: JSON.stringify({ professionalId: candidate }),
      });
      onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!result) return <Loading />;
  if (result.error)
    return (
      <p role="alert">
        {result.error}{" "}
        <button className="text-link" onClick={refresh}>
          تلاش دوباره
        </button>
      </p>
    );
  const options = result.rows.filter(
    (person) => person.id !== order.professionalId,
  );
  if (!options.length)
    return <p>متخصص دیگری برای این تخصص و شهر آماده پذیرش نیست.</p>;
  return (
    <form className="order-assign-form" onSubmit={assign}>
      <div className="form-group">
        <label htmlFor="assignment-professional">متخصص آماده پذیرش</label>
        <select
          id="assignment-professional"
          value={candidate}
          required
          disabled={busy}
          onChange={(e) => setCandidate(e.target.value)}
        >
          <option value="">انتخاب متخصص</option>
          {options.map((person) => (
            <option value={person.id} key={person.id}>
              {person.name}
            </option>
          ))}
        </select>
      </div>
      <button className="button primary" disabled={busy || !candidate}>
        {busy ? "در حال ثبت…" : "ثبت ارجاع"}
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </form>
  );
}

function AssignmentsBoard() {
  const { result, refresh } = useOrderList("/admin/orders", true);
  const [selected, setSelected] = useState(null);
  const [saved, setSaved] = useState(false);
  return (
    <>
      {saved && (
        <p className="account-success" role="status">
          ارجاع سفارش ثبت شد.
        </p>
      )}
      {!result ? (
        <Loading />
      ) : result.error ? (
        <p role="alert">
          {result.error}{" "}
          <button className="text-link" onClick={refresh}>
            تلاش دوباره
          </button>
        </p>
      ) : result.rows.length === 0 ? (
        <p className="empty-state">
          هنوز سفارشی با پرداخت تأییدشده وجود ندارد.
        </p>
      ) : (
        <ul className="assigned-order-list">
          {result.rows.map((order) => (
            <li className="account-panel" key={order.id}>
              <OrderSummary order={order} />
              <p>
                {order.professionalName
                  ? `متخصص فعلی: ${order.professionalName}`
                  : "در انتظار ارجاع"}
              </p>
              <button
                className="button secondary"
                aria-expanded={selected === order.id}
                onClick={() => {
                  setSelected(selected === order.id ? null : order.id);
                  setSaved(false);
                }}
              >
                {order.professionalId ? "تغییر متخصص" : "ارجاع به متخصص"}
              </button>
              {selected === order.id && (
                <AssignmentForm
                  order={order}
                  onSaved={() => {
                    setSelected(null);
                    setSaved(true);
                    refresh();
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function AdminAssignments() {
  const { user, loading, error, refresh } = useAuth();
  return (
    <div className="container page-content assigned-orders">
      <div className="page-title">
        <h1>ارجاع سفارش‌ها</h1>
        {user?.admin && (
          <a className="text-link" href="/admin">
            مدیریت تبلیغات
          </a>
        )}
      </div>
      {loading ? (
        <Loading />
      ) : error ? (
        <p role="alert">
          {error}{" "}
          <button className="text-link" onClick={refresh}>
            تلاش دوباره
          </button>
        </p>
      ) : !user ? (
        <a className="button primary" href="/account?next=%2Fadmin%2Forders">
          ورود مدیر
        </a>
      ) : !user.admin ? (
        <p>حساب شما دسترسی مدیریت ندارد.</p>
      ) : (
        <AssignmentsBoard key={user.id} />
      )}
    </div>
  );
}

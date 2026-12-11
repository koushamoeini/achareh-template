import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuth } from "../account/Auth";
import { api, navigate, readSaved, signupPath, writeSaved } from "../shared/lib";
import { cityCenters, parseLocation } from "../../../shared/location";
import { cityDistricts } from "../../../shared/districts";
import { Icon } from "../shared/ui";
import MapPicker from "./MapPicker";
const fallback = {
  city: "تهران",
  setCity: () => {},
  active: null,
  addresses: [],
  nearby: null,
  nearbyLoading: false,
  nearbyError: "",
  loading: false,
  openPicker: () => {},
  select: async () => {},
  remove: async () => {},
};
const LocationContext = createContext(fallback);
export { LocationContext };
function guestAddress() {
  try {
    const address = JSON.parse(
      sessionStorage.getItem("khaneyar-guest-address"),
    );
    return address
      ? {
          ...parseLocation(address),
          title:
            typeof address.title === "string"
              ? address.title.slice(0, 40)
              : "نشانی انتخاب‌شده",
        }
      : null;
  } catch {
    return null;
  }
}
export function LocationProvider({ children }) {
  const { user: account, loading: authLoading } = useAuth();
  const user = account?.role === "professional" || account?.admin || account?.support
    ? null
    : account;
  const [city, setCityState] = useState("تهران"),
    [active, setActive] = useState(null),
    [addresses, setAddresses] = useState([]),
    [loading, setLoading] = useState(true),
    [dialog, setDialog] = useState(null),
    [nearby, setNearby] = useState(null),
    [nearbyLoading, setNearbyLoading] = useState(false),
    [nearbyError, setNearbyError] = useState("");
  const version = useRef(0),
    accountId = useRef(null);
  accountId.current = user?.id || null;
  function setCity(value) {
    if (!cityCenters[value]) return;
    setCityState(value);
    writeSaved("khaneyar-city", value);
    setActive((old) => (old?.city === value ? old : null));
  }
  function activate(address) {
    setActive(address);
    if (address) {
      setCityState(address.city);
      writeSaved("khaneyar-city", address.city);
    }
  }
  useEffect(() => {
    if (authLoading) return;
    const current = ++version.current;
    accountId.current = user?.id || null;
    setLoading(true);
    setDialog(null);
    setAddresses([]);
    activate(null);
    if (!user) {
      const guest = guestAddress();
      if (guest) activate(guest);
      else setCityState(readSaved("khaneyar-city", "تهران"));
      setLoading(false);
      return;
    }
    Promise.all([api("/addresses"), api("/location/active")])
      .then(async ([list, result]) => {
        if (current !== version.current) return;
        setAddresses(list);
        if (result.address) {
          activate(result.address);
          try {
            sessionStorage.removeItem("khaneyar-guest-address");
          } catch {}
          return;
        }
        const guest = guestAddress();
        if (!guest) return;
        // Carry the address selected before login into the same checkout/account.
        let chosen = list.find(
          (a) =>
            a.city === guest.city &&
            a.latitude === guest.latitude &&
            a.longitude === guest.longitude &&
            a.street === guest.street &&
            a.plaque === guest.plaque,
        );
        if (!chosen) {
          chosen = await api("/addresses", {
            method: "POST",
            body: JSON.stringify(guest),
          });
          if (current !== version.current || accountId.current !== user.id)
            return;
          setAddresses((old) => [chosen, ...old]);
        }
        if (current !== version.current || accountId.current !== user.id)
          return;
        const selected = await api("/location/active", {
          method: "POST",
          body: JSON.stringify({ addressId: chosen.id }),
        });
        if (current !== version.current || accountId.current !== user.id)
          return;
        activate(selected.address);
        try {
          sessionStorage.removeItem("khaneyar-guest-address");
        } catch {}
      })
      .catch(() => {
        if (current === version.current) activate(null);
      })
      .finally(() => {
        if (current === version.current) setLoading(false);
      });
  }, [user?.id, authLoading]);
  useEffect(() => {
    setNearby(null);
    setNearbyError("");
    if (!active) {
      setNearbyLoading(false);
      return;
    }
    const controller = new AbortController();
    setNearbyLoading(true);
    api("/location/nearby", {
      method: "POST",
      body: JSON.stringify({
        city: active.city,
        latitude: active.latitude,
        longitude: active.longitude,
      }),
      signal: controller.signal,
    })
      .then(setNearby)
      .catch((e) => {
        if (e.name !== "AbortError")
          setNearbyError(
            "بررسی محدوده ممکن نشد؛ فهرست خدمات شهر همچنان در دسترس است.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setNearbyLoading(false);
      });
    return () => controller.abort();
  }, [active?.city, active?.latitude, active?.longitude]);
  async function select(address) {
    const owner = user?.id || null;
    let chosen = address;
    if (user) {
      if (!address.id) {
        chosen = await api("/addresses", {
          method: "POST",
          body: JSON.stringify(address),
        });
        if (accountId.current !== owner) return;
        setAddresses((old) => [chosen, ...old]);
      }
      const result = await api("/location/active", {
        method: "POST",
        body: JSON.stringify({ addressId: chosen.id }),
      });
      chosen = result.address;
      if (accountId.current === owner) {
        try {
          sessionStorage.removeItem("khaneyar-guest-address");
        } catch {}
      }
    } else {
      setDialog(null);
      navigate(signupPath("/account?tab=addresses"));
      return;
    }
    if (accountId.current !== owner) return;
    activate(chosen);
    setDialog(null);
    return chosen;
  }
  async function save(address) {
    const owner = user?.id || null;
    let chosen = address;
    if (user && address.id) {
      chosen = await api(`/addresses/${address.id}`, {
        method: "PATCH",
        body: JSON.stringify(address),
      });
      if (accountId.current !== owner) return;
      setAddresses((old) => old.map((a) => (a.id === chosen.id ? chosen : a)));
    }
    return select(chosen);
  }
  async function remove(id) {
    await api(`/addresses/${id}`, { method: "DELETE" });
    setAddresses((old) => old.filter((a) => a.id !== id));
    setActive((old) => (old?.id === id ? null : old));
  }
  const value = {
    city,
    setCity,
    active,
    addresses,
    loading,
    nearby,
    nearbyLoading,
    nearbyError,
    select,
    save,
    remove,
    openPicker: (options = {}) => setDialog(options),
  };
  return (
    <LocationContext.Provider value={value}>
      {children}
      <LocationDialog options={dialog} close={() => setDialog(null)} />
    </LocationContext.Provider>
  );
}
export const useLocation = () => useContext(LocationContext);
export function AddressBook() {
  const { addresses, active, openPicker, select, remove, loading } =
      useLocation(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirmDelete, setConfirmDelete] = useState(null);
  return (
    <section className="account-address-book">
      <div className="address-book-heading">
        <h2>
          <Icon name="MapPin" size={19} /> نشانی‌های من
        </h2>
        <button
          className="text-link"
          onClick={() => openPicker({ mode: "new" })}
        >
          <Icon name="Plus" size={17} /> نشانی جدید
        </button>
      </div>
      {loading ? (
        <p className="muted" role="status">
          در حال دریافت نشانی‌ها…
        </p>
      ) : addresses.length ? (
        addresses.map((a) => (
          <article
            className={`account-address-card ${active?.id === a.id ? "selected" : ""}`}
            key={a.id}
          >
            <header>
              <strong>{a.title}</strong>
              {active?.id === a.id && <span>نشانی انتخاب‌شده</span>}
            </header>
            <p>
              {a.city}، {a.street}، پلاک {a.plaque}
              {a.unit ? `، واحد ${a.unit}` : ""}
            </p>
            <footer>
              {active?.id !== a.id && (
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      await select(a);
                    } catch (e) {
                      setError(e.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  انتخاب این نشانی
                </button>
              )}
              <button
                className="text-link"
                disabled={busy}
                onClick={() => openPicker({ edit: a })}
              >
                ویرایش
              </button>
              {confirmDelete === a.id ? (
                <>
                  <button
                    className="text-link danger-text"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      try {
                        await remove(a.id);
                        setConfirmDelete(null);
                      } catch (e) {
                        setError(e.message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    تأیید حذف
                  </button>
                  <button
                    className="text-link"
                    onClick={() => setConfirmDelete(null)}
                  >
                    انصراف
                  </button>
                </>
              ) : (
                <button
                  className="text-link muted"
                  disabled={busy}
                  onClick={() => setConfirmDelete(a.id)}
                >
                  حذف
                </button>
              )}
            </footer>
          </article>
        ))
      ) : (
        <div className="address-book-empty">
          <Icon name="MapPin" size={30} />
          <p>نشانی خانه یا محل کار را روی نقشه مشخص کنید.</p>
          <button
            className="button secondary"
            onClick={() => openPicker({ mode: "new" })}
          >
            افزودن اولین نشانی
          </button>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
function LocationDialog({ options, close }) {
  const { active, addresses, select, openPicker } = useLocation();
  const { user } = useAuth();
  const dialog = useRef(null),
    focus = useRef(null);
  const [view, setView] = useState("list"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!options) return;
    setView(
      options.edit || options.mode === "new" || (!active && !addresses.length)
        ? "editor"
        : "list",
    );
    setError("");
  }, [options]);
  useEffect(() => {
    if (!options) return;
    focus.current = document.activeElement;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
    return () => {
      document.body.style.overflow = previous;
      dialog.current?.close();
      focus.current?.focus?.();
    };
  }, [!!options]);
  if (!options) return null;
  async function choose(address) {
    setBusy(true);
    setError("");
    try {
      await select(address);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className={`location-dialog ${view === "list" ? "is-list" : "is-editor"}`}
      aria-label="انتخاب نشانی دریافت خدمات"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      {view === "list" ? (
        <>
          <header className="location-dialog-header">
            <div>
              <h2>کجا به کمک نیاز دارید؟</h2>
              <p>خدمات با توجه به نشانی انتخاب‌شده نمایش داده می‌شوند.</p>
            </div>
            <button
              className="dialog-icon-button"
              onClick={close}
              aria-label="بستن انتخاب نشانی"
            >
              <Icon name="X" />
            </button>
          </header>
          <div className="address-choice-list">
            {active && !active.id && (
              <button
                className="address-choice selected"
                onClick={() => close()}
              >
                <Icon name="MapPin" />
                <span>
                  <strong>{active.title || "نشانی انتخاب‌شده"}</strong>
                  <small>
                    {active.city}، {active.street}
                  </small>
                </span>
                <Icon name="CheckCircle2" />
              </button>
            )}
            {addresses.map((a) => (
              <div
                className={`address-choice-row ${active?.id === a.id ? "selected" : ""}`}
                key={a.id}
              >
                <button
                  className="address-choice"
                  onClick={() => choose(a)}
                  disabled={busy}
                >
                  <Icon name={a.title === "محل کار" ? "Wrench" : "House"} />
                  <span>
                    <strong>{a.title}</strong>
                    <small>
                      {a.city}، {a.street}، پلاک {a.plaque}
                      {a.unit ? `، واحد ${a.unit}` : ""}
                    </small>
                  </span>
                  <span className="address-radio" aria-hidden="true">
                    {active?.id === a.id && <i />}
                  </span>
                </button>
                <button
                  className="edit-address-link"
                  onClick={() => openPicker({ edit: a })}
                >
                  ویرایش نشانی
                </button>
              </div>
            ))}
            {!addresses.length && !active && (
              <p className="muted">هنوز نشانی انتخاب نکرده‌اید.</p>
            )}
          </div>
          <footer className="address-choice-footer">
            <button
              className="button primary full-width"
              disabled={busy}
              onClick={() => openPicker({ mode: "new" })}
            >
              <Icon name="Plus" size={19} /> افزودن نشانی جدید
            </button>
            {!user && (
              <p>
                فعلاً در همین نشست مرورگر نگهداری می‌شود؛ برای ذخیره در حساب،
                وارد شوید.
              </p>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </footer>
        </>
      ) : (
        <AddressEditor seed={options.edit || null} close={close} />
      )}
    </dialog>
  );
}
function AddressEditor({ seed, close }) {
  const { city: currentCity, save } = useLocation();
  const { user } = useAuth();
  const [step, setStep] = useState("map"),
    [city, setCity] = useState(seed?.city || currentCity),
    [point, setPoint] = useState(
      seed ? { latitude: seed.latitude, longitude: seed.longitude } : null,
    ),
    [fields, setFields] = useState({
      title: seed?.title || "منزل",
      district: seed?.district || "",
      street: seed?.street || "",
      plaque: seed?.plaque || "",
      unit: seed?.unit || "",
      postalCode: seed?.postalCode || "",
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [suggestion, setSuggestion] = useState(""),
    [geoError, setGeoError] = useState("");
  const alive = useRef(true);
  const suggestedDistrict = useRef("");
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function confirmMap(p) {
    setPoint(p);
    setBusy(true);
    setError("");
    setGeoError("");
    try {
      const result = await api("/location/reverse", {
        method: "POST",
        body: JSON.stringify({ city, ...p }),
      });
      if (!alive.current) return;
      setSuggestion(result.street || "");
      const previousDistrict = suggestedDistrict.current;
      suggestedDistrict.current = result.district || "";
      setFields((old) => ({
          ...old,
          street:
            result.street && (!old.street || old.street === suggestion)
              ? result.street
              : old.street,
          district: !old.district || old.district === previousDistrict
            ? result.district || ""
            : old.district,
        }));
    } catch {
      if (alive.current)
        setGeoError("نشانی پیشنهادی دریافت نشد؛ نشانی را خودتان وارد کنید.");
    } finally {
      if (alive.current) {
        setBusy(false);
        setStep("details");
      }
    }
  }
  async function submit(e) {
    e.preventDefault();
    setError("");
    try {
      const data = {
        ...parseLocation({ city, ...fields, ...point }),
        title: fields.title,
        district: fields.district,
        ...(seed?.id ? { id: seed.id } : {}),
      };
      setBusy(true);
      await save(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header className="location-dialog-header">
        <button
          className="dialog-icon-button"
          onClick={() => (step === "details" ? setStep("map") : close())}
          aria-label={
            step === "details" ? "بازگشت به نقشه" : "بستن انتخاب نشانی"
          }
        >
          <Icon name={step === "details" ? "ArrowRight" : "X"} />
        </button>
        <div>
          <h2>{step === "map" ? "موقعیت روی نقشه" : "جزئیات نشانی"}</h2>
          <p>
            {step === "map"
              ? "نشان را روی ورودی ساختمان قرار دهید."
              : "نشانی پیشنهادی را بررسی و تکمیل کنید."}
          </p>
        </div>
        {step === "map" && (
          <select
            className="location-city-select"
            aria-label="شهر نشانی"
            value={city}
            disabled={busy}
            onChange={(e) => {
              setCity(e.target.value);
              setPoint(null);
              setSuggestion("");
              setFields((old) => ({ ...old, street: "", district: "" }));
            }}
          >
            {Object.keys(cityCenters).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
      </header>
      {step === "map" ? (
        <>
          <MapPicker
            key={city}
            city={city}
            value={point}
            // Only explicit confirmation commits the address point. Draft map
            // movement/resizing must never erase a confirmed address.
            onChange={() => {}}
            onConfirm={confirmMap}
            busy={busy}
          />
          <details className="geocoder-privacy">
            <summary>درباره نقشه و حریم خصوصی</summary>
            <p>
              با تأیید نقطه، مختصات تقریبی برای پیشنهاد نشانی به Photon /
              OpenStreetMap ارسال می‌شود. پلاک و اطلاعات شخصی ارسال نمی‌شود.
            </p>
          </details>
        </>
      ) : (
        <form className="address-details-form" onSubmit={submit}>
          <div className="chosen-point-summary">
            <span>
              <Icon name="MapPin" size={20} />
              <strong>موقعیت انتخاب‌شده در {city}</strong>
            </span>
            <button
              type="button"
              className="text-link"
              onClick={() => setStep("map")}
            >
              تغییر نقطه
            </button>
          </div>
          {suggestion && (
            <div className="suggested-address">
              <span>پیشنهاد نقشه · قابل ویرایش</span>
              <p>{suggestion}</p>
              {fields.street !== suggestion && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => setFields({ ...fields, street: suggestion })}
                >
                  استفاده از این نشانی
                </button>
              )}
            </div>
          )}
          {geoError && (
            <p className="map-warning" role="status">
              {geoError}
            </p>
          )}
          <div className="form-group">
            <label htmlFor="location-title">عنوان نشانی</label>
            <input
              id="location-title"
              required
              maxLength={40}
              value={fields.title}
              onChange={(e) => setFields({ ...fields, title: e.target.value })}
              placeholder="مثلاً گاندی، ونک یا ولیعصر"
            />
            <div className="address-title-options">
              {["منزل", "محل کار", "سایر"].map((title) => (
                <button
                  type="button"
                  className={fields.title === title ? "selected" : ""}
                  key={title}
                  onClick={() => setFields({ ...fields, title })}
                >
                  {title}
                </button>
              ))}
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="location-district">منطقه شهرداری {city}</label>
            <select
              id="location-district"
              required
              value={fields.district}
              onChange={(e) =>
                setFields({ ...fields, district: e.target.value })
              }
            >
              <option value="">انتخاب منطقه</option>
              {(cityDistricts[city] || []).map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
            <small>
              اگر نقشه منطقه را پیشنهاد داد، آن را بررسی و در صورت نیاز اصلاح کنید.
            </small>
          </div>
          <div className="form-group">
            <label htmlFor="location-street">شرح نشانی</label>
            <textarea
              id="location-street"
              required
              minLength={10}
              maxLength={350}
              rows={3}
              value={fields.street}
              onChange={(e) => setFields({ ...fields, street: e.target.value })}
              placeholder="شهر، محله، خیابان و کوچه"
            />
          </div>
          <div className="address-fields">
            <div className="form-group">
              <label htmlFor="location-plaque">پلاک</label>
              <input
                id="location-plaque"
                required
                maxLength={20}
                value={fields.plaque}
                onChange={(e) =>
                  setFields({ ...fields, plaque: e.target.value })
                }
                placeholder="مثلاً ۱۲"
              />
            </div>
            <div className="form-group">
              <label htmlFor="location-unit">واحد (اختیاری)</label>
              <input
                id="location-unit"
                maxLength={12}
                value={fields.unit}
                onChange={(e) => setFields({ ...fields, unit: e.target.value })}
                placeholder="مثلاً ۳"
              />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="location-postal">کد پستی (اختیاری)</label>
            <input
              id="location-postal"
              inputMode="numeric"
              dir="ltr"
              pattern="[0-9۰-۹٠-٩]{10}"
              maxLength={10}
              value={fields.postalCode}
              onChange={(e) =>
                setFields({ ...fields, postalCode: e.target.value })
              }
            />
          </div>
          {error && (
            <p className="error error-box" role="alert">
              {error}
            </p>
          )}
          <footer className="address-details-footer">
            <p>
              {user
                ? "این نشانی در حساب ذخیره و برای دریافت خدمات انتخاب می‌شود."
                : "این نشانی در همین نشست مرورگر نگهداری می‌شود."}
            </p>
            <button
              type="submit"
              className="button primary full-width"
              disabled={busy}
            >
              {busy
                ? "در حال ذخیره…"
                : seed
                  ? "ذخیره تغییرات و انتخاب نشانی"
                  : "ثبت و انتخاب نشانی"}
              <Icon name="Check" size={18} />
            </button>
          </footer>
        </form>
      )}
    </>
  );
}

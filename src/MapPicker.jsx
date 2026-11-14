import React, { useEffect, useRef, useState } from "react";
import { cityCenters, validPoint } from "../shared/location";
import { Icon } from "./ui";
import "leaflet/dist/leaflet.css";
export default function MapPicker({ city, value, onChange }) {
  const container = useRef(null),
    map = useRef(null),
    callback = useRef(onChange),
    initial = useRef(value);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [locating, setLocating] = useState(false),
    [tileWarning, setTileWarning] = useState(false);
  callback.current = onChange;
  useEffect(() => {
    let disposed = false;
    setReady(false);
    setError("");
    setTileWarning(false);
    let resize;
    import("leaflet")
      .then((module) => {
        if (disposed) return;
        const L = module.default || module,
          center = initial.current || {
            latitude: cityCenters[city][0],
            longitude: cityCenters[city][1],
          };
        const m = L.map(container.current, {
          scrollWheelZoom: false,
          zoomControl: true,
          minZoom: 10,
          maxZoom: 19,
        }).setView(
          [center.latitude, center.longitude],
          initial.current ? 16 : 13,
        );
        map.current = m;
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
          referrerPolicy: "strict-origin-when-cross-origin",
        })
          .on("tileerror", () => {
            if (!disposed) setTileWarning(true);
          })
          .addTo(m);
        m.on("movestart", () => callback.current(null));
        m.on("click", (e) => m.panTo(e.latlng));
        m.getContainer().setAttribute(
          "aria-label",
          "نقشه انتخاب موقعیت؛ با کلیدهای جهت‌دار جابه‌جا کنید",
        );
        m.getContainer().setAttribute("role", "region");
        if (typeof ResizeObserver !== "undefined") {
          resize = new ResizeObserver(() => m.invalidateSize());
          resize.observe(container.current);
        }
        setReady(true);
      })
      .catch(() => {
        if (!disposed)
          setError("بارگذاری نقشه انجام نشد. صفحه را دوباره باز کنید.");
      });
    return () => {
      disposed = true;
      resize?.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, [city]);
  function confirm() {
    const point = map.current?.getCenter();
    if (!point) return;
    const next = {
      latitude: Number(point.lat.toFixed(6)),
      longitude: Number(point.lng.toFixed(6)),
    };
    if (!validPoint(city, next.latitude, next.longitude)) {
      setError(
        "نقطه انتخاب‌شده خارج از محدوده این شهر است. نقشه را به نشانی خود برگردانید.",
      );
      return;
    }
    setError("");
    callback.current(next);
  }
  function locate() {
    setError("");
    if (!navigator.geolocation) {
      setError(
        "مرورگر شما موقعیت‌یابی را پشتیبانی نمی‌کند. نشانی را روی نقشه انتخاب کنید.",
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const { latitude, longitude } = position.coords;
        if (!validPoint(city, latitude, longitude)) {
          setError(
            "موقعیت فعلی با شهر انتخاب‌شده همخوانی ندارد. شهر را اصلاح کنید یا نقطه را دستی انتخاب کنید.",
          );
          return;
        }
        map.current?.setView([latitude, longitude], 17);
      },
      () => {
        setLocating(false);
        setError(
          "دسترسی به موقعیت فعلی ممکن نشد. می‌توانید نقشه را دستی جابه‌جا کنید.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }
  return (
    <div className="map-picker">
      <div className="map-instructions">
        <strong>
          <Icon name="MapPin" size={18} /> موقعیت دقیق نشانی در {city}
        </strong>
        <p>
          نقشه را جابه‌جا کنید تا نشان روی درِ ورودی ساختمان قرار بگیرد، سپس
          موقعیت را تأیید کنید.
        </p>
      </div>
      <div className="map-stage">
        <div ref={container} className="location-map" dir="ltr" />
        <span className="map-center-pin" aria-hidden="true">
          <Icon name="MapPin" size={38} />
          <i />
        </span>
        {!ready && !error && (
          <div className="map-loading" role="status">
            در حال بارگذاری نقشه…
          </div>
        )}
        <button
          className="locate-button"
          type="button"
          disabled={!ready || locating}
          onClick={locate}
        >
          <Icon name="MapPin" size={16} />
          {locating ? "در حال پیدا کردن…" : "موقعیت من"}
        </button>
      </div>
      <div className="map-confirm-row">
        <span className={value ? "map-selected" : "muted"} role="status">
          {value ? (
            <>
              <Icon name="CheckCircle2" size={17} /> موقعیت تأیید شد
            </>
          ) : (
            "موقعیت را تأیید کنید"
          )}
        </span>
        <button
          className="button secondary"
          type="button"
          disabled={!ready}
          onClick={confirm}
        >
          تأیید موقعیت روی نقشه
        </button>
      </div>
      {tileWarning && (
        <p className="map-warning" role="status">
          تصویر بعضی بخش‌های نقشه دریافت نشد. اتصال را بررسی کنید و پس از نمایش
          نقشه، موقعیت را تأیید کنید.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

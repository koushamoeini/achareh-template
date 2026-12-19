import React, { useEffect, useRef, useState } from "react";
import { cityCenters, validPoint } from "../../../shared/location";
import { createMapEngine } from "./map-engine";
import { Icon } from "../shared/ui";
import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "../styles/address-map.css";
export default function MapPicker({
  city,
  value,
  onChange,
  onConfirm,
  busy = false,
}) {
  const container = useRef(null),
    map = useRef(null),
    callback = useRef(onChange),
    initial = useRef(value),
    selected = useRef(value),
    locked = useRef(false);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [locating, setLocating] = useState(false),
    [tileWarning, setTileWarning] = useState(false),
    [moving, setMoving] = useState(false),
    [confirmed, setConfirmed] = useState(value);
  callback.current = onChange;
  useEffect(() => {
    const controller = new AbortController();
    let resize;
    setReady(false);
    setError("");
    setTileWarning(false);
    const center = initial.current || {
      latitude: cityCenters[city][0],
      longitude: cityCenters[city][1],
    };
    createMapEngine(container.current, {
      ...center,
      zoom: initial.current ? 17 : 15,
      signal: controller.signal,
      onTileError: () => {
        if (!controller.signal.aborted) setTileWarning(true);
      },
    })
      .then((m) => {
        if (controller.signal.aborted) {
          m.remove();
          return;
        }
        map.current = m;
        m.on("movestart", () => {
          if (controller.signal.aborted || locked.current) return;
          setMoving(true);
        });
        m.on("moveend", () => {
          if (controller.signal.aborted || locked.current) return;
          setMoving(false);
          const center = m.getCenter(),
            previous = selected.current;
          // Resize and zoom events can fire movestart without changing the pin.
          if (
            previous &&
            (Math.abs(center.lat - previous.latitude) > 0.000001 ||
              Math.abs(center.lng - previous.longitude) > 0.000001)
          ) {
            selected.current = null;
            setConfirmed(null);
            callback.current(null);
          }
        });
        m.on("click", (e) => {
          if (!controller.signal.aborted && !locked.current) m.panTo(e.latlng);
        });
        const target = m.getContainer();
        target.setAttribute(
          "aria-label",
          "نقشه انتخاب موقعیت؛ با کلیدهای جهت‌دار جابه‌جا کنید",
        );
        target.setAttribute("role", "region");
        if (typeof ResizeObserver !== "undefined") {
          resize = new ResizeObserver(() => {
            if (!controller.signal.aborted) m.invalidateSize();
          });
          resize.observe(container.current);
        }
        setReady(true);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "نقشه باز نشد. اتصال را بررسی کنید و دوباره وارد این بخش شوید.",
          );
      });
    return () => {
      controller.abort();
      resize?.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, [city]);
  function confirm() {
    const p = map.current?.getCenter();
    if (!p) return;
    const next = {
      latitude: Number(p.lat.toFixed(6)),
      longitude: Number(p.lng.toFixed(6)),
    };
    if (!validPoint(city, next.latitude, next.longitude)) {
      setError(
        "موقعیت انتخاب‌شده خارج از محدوده این شهر است. شهر را اصلاح کنید یا نقشه را برگردانید.",
      );
      return;
    }
    setError("");
    selected.current = next;
    setConfirmed(next);
    // Freeze callbacks immediately; busy props arrive on the next render.
    if (onConfirm) locked.current = true;
    callback.current(next);
    onConfirm?.(next);
  }
  function locate() {
    setError("");
    if (!navigator.geolocation) {
      setError(
        "موقعیت‌یابی در این مرورگر در دسترس نیست؛ نقطه را روی نقشه انتخاب کنید.",
      );
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => {
        setLocating(false);
        if (!validPoint(city, latitude, longitude)) {
          setError(
            "موقعیت فعلی خارج از محدودهٔ خدمات است. یک نشانی در تهران انتخاب کنید.",
          );
          return;
        }
        map.current?.setView([latitude, longitude], 17);
      },
      () => {
        setLocating(false);
        setError(
          "دسترسی به موقعیت داده نشد؛ می‌توانید نقطه را دستی انتخاب کنید.",
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }
  return (
    <div
      className={`map-picker map-picker-modern ${busy ? "is-busy" : ""}`}
      aria-busy={busy}
    >
      <div className="map-stage">
        <div className="map-area-label">
          <span />
          {city}
          <small>انتخاب ورودی ساختمان</small>
        </div>
        <div ref={container} className="location-map" dir="ltr" />
        <div
          className={`address-center-marker ${moving ? "is-moving" : ""}`}
          aria-hidden="true"
        >
          <span>{moving ? "نشان را روی ورودی ببر" : "ورودی ساختمان"}</span>
          <div className="entrance-pin">
            <Icon name="House" size={19} />
          </div>
          <i />
        </div>
        {!ready && !error && (
          <div className="map-loading" role="status">
            <Icon name="LoaderCircle" className="spin" /> در حال آماده‌کردن
            نقشه…
          </div>
        )}
        <div className="map-zoom-controls" role="group" aria-label="بزرگ‌نمایی نقشه">
          <button
            type="button"
            disabled={!ready || busy}
            onClick={() => map.current?.zoomIn()}
            aria-label="بزرگ‌نمایی نقشه"
          >
            <Icon name="Plus" size={20} />
          </button>
          <button
            type="button"
            disabled={!ready || busy}
            onClick={() => map.current?.zoomOut()}
            aria-label="کوچک‌نمایی نقشه"
          >
            <Icon name="Minus" size={20} />
          </button>
        </div>
        <button
          type="button"
          className="locate-button"
          disabled={!ready || locating || busy}
          onClick={locate}
        >
          <Icon
            name={locating ? "LoaderCircle" : "LocateFixed"}
            className={locating ? "spin" : ""}
            size={18}
          />
          {locating ? "در حال پیدا کردن…" : "موقعیت من"}
        </button>
      </div>
      <div className="map-action-sheet">
        <div className="map-step-caption">
          <span>۱</span> موقعیت روی نقشه <i /> <span>۲</span> جزئیات نشانی
        </div>
        <strong>اینجا به خدمات نیاز دارید؟</strong>
        <p>نقشه را جابه‌جا کنید تا نشان روی ورودی ساختمان قرار بگیرد.</p>
        {confirmed && !onConfirm && (
          <span className="map-selected" role="status">
            <Icon name="CheckCircle2" size={16} /> موقعیت تأیید شد
          </span>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {tileWarning && (
          <p className="map-warning" role="status">
            بخشی از تصویر نقشه دریافت نشد؛ اتصال را بررسی کنید.
          </p>
        )}
        <button
          type="button"
          className="button primary full-width"
          disabled={!ready || moving || busy}
          onClick={confirm}
        >
          {busy
            ? "در حال دریافت نشانی…"
            : onConfirm
              ? "تأیید موقعیت و ادامه"
              : "تأیید موقعیت روی نقشه"}
          <Icon name="ArrowLeft" size={18} />
        </button>
      </div>
    </div>
  );
}

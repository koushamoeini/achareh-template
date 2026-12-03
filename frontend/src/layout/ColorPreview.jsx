import React, { useEffect, useState } from "react";
import { Icon } from "../shared/ui";
import "../styles/color-preview.css";

const defaults = ["#125638", "#b83241"];
const key = "khaneyar-color-preview";
const valid = (value) => /^#[0-9a-f]{6}$/i.test(value);

export default function ColorPreview() {
  const [open, setOpen] = useState(false);
  const [colors, setColors] = useState(defaults);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved) && saved.length === 2 && saved.every(valid))
        setColors(saved);
    } catch {
      /* Storage is optional. */
    }
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    const properties = [
      "--brand",
      "--gold",
      "--brand-ink",
      "--brand-wash",
      "--gold-hover",
      "--gold-ink",
      "--gold-wash",
      "--gold-line",
      "--accent-dark",
    ];
    if (colors[0] === defaults[0] && colors[1] === defaults[1]) {
      properties.forEach((property) => root.style.removeProperty(property));
      try {
        localStorage.removeItem(key);
      } catch {
        /* Storage is optional. */
      }
      return;
    }
    const [primary, secondary] = colors;
    root.style.setProperty("--brand", primary);
    root.style.setProperty("--gold", secondary);
    root.style.setProperty(
      "--brand-ink",
      `light-dark(color-mix(in srgb, ${primary} 80%, black), color-mix(in srgb, ${primary} 30%, white))`,
    );
    root.style.setProperty(
      "--brand-wash",
      `light-dark(color-mix(in srgb, ${primary} 12%, white), color-mix(in srgb, ${primary} 35%, #101e19))`,
    );
    root.style.setProperty(
      "--gold-hover",
      `color-mix(in srgb, ${secondary} 75%, white)`,
    );
    root.style.setProperty(
      "--gold-ink",
      `light-dark(color-mix(in srgb, ${secondary} 45%, black), color-mix(in srgb, ${secondary} 55%, white))`,
    );
    root.style.setProperty(
      "--gold-wash",
      `light-dark(color-mix(in srgb, ${secondary} 16%, white), color-mix(in srgb, ${secondary} 18%, #101e19))`,
    );
    root.style.setProperty(
      "--gold-line",
      `color-mix(in srgb, ${secondary} 55%, #888)`,
    );
    root.style.setProperty(
      "--accent-dark",
      `color-mix(in srgb, ${primary} 75%, black)`,
    );
    try {
      localStorage.setItem(key, JSON.stringify(colors));
    } catch {
      /* Storage is optional. */
    }
  }, [colors]);
  return (
    <aside className="color-preview" dir="rtl" aria-label="آزمایش رنگ سایت">
      <button
        className="color-preview-toggle"
        type="button"
        aria-label="آزمایش رنگ سایت"
        title="آزمایش رنگ سایت"
        aria-expanded={open}
        aria-controls="color-preview-panel"
        onClick={() => setOpen(!open)}
      >
        <Icon name="SlidersHorizontal" size={18} /> <span>آزمایش رنگ</span>
      </button>
      {open && (
        <div id="color-preview-panel" className="color-preview-panel">
          <strong>رنگ‌های سایت</strong>
          <p>دو رنگ را انتخاب کنید و نتیجه را همان لحظه ببینید.</p>
          {["رنگ اصلی", "رنگ مکمل"].map((label, index) => (
            <label key={label}>
              <span>
                {label}
                <small dir="ltr">{colors[index].toUpperCase()}</small>
              </span>
              <input
                type="color"
                value={colors[index]}
                onChange={(event) =>
                  setColors((current) =>
                    current.map((color, i) =>
                      i === index ? event.target.value : color,
                    ),
                  )
                }
              />
            </label>
          ))}
          <button type="button" onClick={() => setColors(defaults)}>
            بازگشت به رنگ اولیه
          </button>
          <small>این تغییر فقط در مرورگر شما ذخیره می‌شود.</small>
        </div>
      )}
    </aside>
  );
}

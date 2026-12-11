import React, { useEffect, useRef, useState } from "react";
import { Icon } from "../shared/ui";
function preference() {
  try {
    const saved = localStorage.getItem("khaneyar-theme");
    return saved === "dark" || saved === "light" ? saved : "system";
  } catch {
    return "system";
  }
}
export default function ThemeToggle({ labeled = false }) {
  // The server and first client render agree; the pre-paint script styles HTML.
  const [theme, setTheme] = useState("light");
  const manual = useRef(null);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const sync = () => {
      const saved = manual.current || preference();
      const next =
        saved === "system" ? (media?.matches ? "dark" : "light") : saved;
      document.documentElement.dataset.theme = next;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = next === "dark" ? "#101e2b" : "#f5f9fc";
      setTheme(next);
    };
    const storage = (event) => {
      if (!event.key || event.key === "khaneyar-theme") {
        manual.current = null;
        sync();
      }
    };
    sync();
    media?.addEventListener?.("change", sync);
    window.addEventListener("storage", storage);
    return () => {
      media?.removeEventListener?.("change", sync);
      window.removeEventListener("storage", storage);
    };
  }, []);
  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    manual.current = next;
    try {
      localStorage.setItem("khaneyar-theme", next);
    } catch {}
    // Apply even if browser storage is unavailable.
    document.documentElement.dataset.theme = next;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = next === "dark" ? "#101e2b" : "#f5f9fc";
    setTheme(next);
  }
  return (
    <button
      type="button"
      className={`theme-toggle${labeled ? " theme-toggle-labeled" : ""}`}
      onClick={toggle}
      aria-label={
        theme === "dark" ? "فعال‌کردن حالت روشن" : "فعال‌کردن حالت تاریک"
      }
      aria-pressed={theme === "dark"}
      title={theme === "dark" ? "حالت روشن" : "حالت تاریک"}
    >
      <Icon name={theme === "dark" ? "Sun" : "Moon"} size={20} />
      {labeled && <span>{theme === "dark" ? "حالت روشن" : "حالت تاریک"}</span>}
    </button>
  );
}

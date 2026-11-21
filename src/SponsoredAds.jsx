import React, { useEffect, useState } from "react";
import { api } from "./lib";
import { Icon } from "./ui";

export function SponsorCard({ campaign, onDismiss, preview }) {
  return (
    <aside
      className={onDismiss ? "sponsor-card sponsor-popup" : "sponsor-card"}
      aria-label="تبلیغ"
    >
      <div>
        <small className="sponsor-label">تبلیغ · {campaign.sponsor}</small>
        <h2>{campaign.title}</h2>
        <p>{campaign.message}</p>
      </div>
      {preview ? (
        <span className="button secondary">{campaign.cta}</span>
      ) : (
        <a
          href={campaign.url}
          target="_blank"
          rel="sponsored noopener noreferrer"
          className="button secondary"
        >
          {campaign.cta}
          <Icon name="ArrowUpLeft" size={16} />
        </a>
      )}
      {onDismiss && (
        <button
          type="button"
          aria-label="بستن تبلیغ"
          className="sponsor-close"
          onClick={onDismiss}
        >
          <Icon name="X" size={19} />
        </button>
      )}
    </aside>
  );
}

const seen = new Set();
export default function SponsoredAds() {
  const [ads, setAds] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api("/ads", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setAds(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!ads?.popup) return;
    const key = `khaneyar-ad:${ads.popup.id}`;
    const alreadySeen = () => {
      try {
        return seen.has(key) || sessionStorage.getItem(key) === "1";
      } catch {
        return seen.has(key);
      }
    };
    const timer = window.setInterval(() => {
      if (alreadySeen()) return window.clearInterval(timer);
      if (document.hidden || document.querySelector("dialog[open]")) return;
      window.clearInterval(timer);
      seen.add(key);
      try {
        sessionStorage.setItem(key, "1");
      } catch {}
      setOpen(true);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [ads?.popup]);
  return (
    <>
      {ads?.banner && <SponsorCard campaign={ads.banner} />}
      {open && ads?.popup && (
        <SponsorCard campaign={ads.popup} onDismiss={() => setOpen(false)} />
      )}
    </>
  );
}

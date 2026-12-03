import React, { useEffect, useState } from "react";
import { api } from "../shared/lib";
import { Icon } from "../shared/ui";

export function SponsorCard({ campaign, onDismiss, preview }) {
  return (
    <aside
      className={
        onDismiss ? "sponsor-card sponsor-dismissible" : "sponsor-card"
      }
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

export default function SponsoredAds() {
  const [ads, setAds] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api("/ads", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setAds(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return (
    <>
      {ads?.banner && <SponsorCard campaign={ads.banner} />}
      {!dismissed && ads?.popup && (
        <SponsorCard
          campaign={ads.popup}
          onDismiss={() => setDismissed(true)}
        />
      )}
    </>
  );
}

import React from "react";
import artworkById from "./specialty-art-map.json";

export function specialtyArtwork(service) {
  return artworkById[service.id] || null;
}

export default function SpecialtyIllustration({ service, lazy = false }) {
  const artwork = specialtyArtwork(service);
  if (!artwork) return null;
  return (
    <div className="specialty-illustration" aria-hidden="true">
      <div className={`specialty-illustration-image art-cell-${artwork[1]}`}>
        <img
          src={`/images/illustrations/catalog-specialty-${String(artwork[0]).padStart(2, "0")}-v1.webp`}
          loading={lazy ? "lazy" : "eager"}
          decoding="async"
          alt=""
        />
      </div>
    </div>
  );
}

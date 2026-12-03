import React from "react";
const images = {
  "decor-ee3c2a7e15": "a0",
  "decor-ca049b87cc": "a1",
  "mobile-8d7b4694db": "a2",
  "computer-29bb6477df": "a3",
  "digital-41a2f00e5e": "a4",
  "decor-61a95b9e73": "a5",
  "handyman-db0a597310": "a6",
  "masonry-2b24a1f8ad": "a7",
  "masonry-eaba6d44a4": "a8",
  "doors-3da84b80c4": "a9",
  plumbing: "a10",
  cleaning: "a11",
  heating: "b0",
  electric: "b1",
  washer: "b2",
  lights: "b3",
};
export function illustrationFor(id) {
  return images[id];
}
export default function HomeIllustration({ name, className = "" }) {
  return (
    <span
      className={`home-illustration illustration-${name} ${className}`}
      aria-hidden="true"
    />
  );
}

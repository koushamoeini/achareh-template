// Homepage-only editorial images. Other catalog pages keep their own artwork.
const homeServicePhotos = {
  "decor-ee3c2a7e15": "patina-object-v4",
  "decor-ca049b87cc": "plaster-finished-v3",
  "mobile-8d7b4694db": "mobile-software-finished-v3",
  "computer-29bb6477df": "computer-repair",
  "digital-41a2f00e5e": "web-design-finished-v3",
  "decor-61a95b9e73": "house-painting-finished-v3",
  "handyman-db0a597310": "locksmith-finished-v3",
  "masonry-2b24a1f8ad": "roof-waterproofing-finished-v3",
  "masonry-eaba6d44a4": "foundation-waterproofing",
  "doors-3da84b80c4": "welding",
  heating: "boiler",
  plumbing: "plumbing-finished-v3",
  electric: "electric-object-v4",
  washer: "washing-machine",
  lights: "lighting",
};

export const homePhotoFor = (id) => homeServicePhotos[id];
export const homePhotoPath = (name) =>
  `/images/home-services-v2/blue-orange-${name}.webp`;

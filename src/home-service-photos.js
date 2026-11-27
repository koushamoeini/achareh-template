// Homepage-only editorial images. Other catalog pages keep their own artwork.
const homeServicePhotos = {
  "decor-ee3c2a7e15": "patina-modest-v1",
  "decor-ca049b87cc": "plaster",
  "mobile-8d7b4694db": "mobile-software",
  "computer-29bb6477df": "computer-repair",
  "digital-41a2f00e5e": "web-design-modest-v1",
  "decor-61a95b9e73": "house-painting",
  "handyman-db0a597310": "locksmith",
  "masonry-2b24a1f8ad": "roof-waterproofing",
  "masonry-eaba6d44a4": "foundation-waterproofing",
  "doors-3da84b80c4": "welding",
  heating: "boiler",
  plumbing: "plumbing",
  electric: "electrical-modest-v1",
  washer: "washing-machine",
  lights: "lighting",
};

export const homePhotoFor = (id) => homeServicePhotos[id];
export const homePhotoPath = (name) => `/images/home-services-v2/${name}.webp`;

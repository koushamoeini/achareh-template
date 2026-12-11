import { localizeMapStyle } from "./map-style";
export async function createMapEngine(
  container,
  { latitude, longitude, zoom, onTileError, signal },
) {
  if (typeof WebGLRenderingContext !== "undefined" && !signal?.aborted) {
    let raw;
    try {
      const M = await import("maplibre-gl");
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const nextWorker =
        typeof process !== "undefined" && process.env.NEXT_PUBLIC_MAP_WORKER_URL;
      const workerUrl = nextWorker || (await import(
        "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
      )).default;
      M.setWorkerUrl(workerUrl);
      M.setWorkerCount(1);
      const styleController = new AbortController();
      const abortStyle = () => styleController.abort();
      signal?.addEventListener("abort", abortStyle, { once: true });
      const styleTimeout = setTimeout(abortStyle, 8500);
      let style;
      try {
        const response = await fetch(
          "https://tiles.openfreemap.org/styles/positron",
          { signal: styleController.signal },
        );
        if (!response.ok) throw Error("Map style unavailable");
        style = localizeMapStyle(await response.json());
      } finally {
        clearTimeout(styleTimeout);
        signal?.removeEventListener("abort", abortStyle);
      }
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      raw = new M.Map({
        container,
        style,
        center: [longitude, latitude],
        zoom,
        minZoom: 10,
        maxZoom: 19,
        attributionControl: { compact: false },
        dragRotate: false,
        pitchWithRotate: false,
        touchZoomRotate: { around: "center" },
        touchPitch: false,
        scrollZoom: { around: "center" },
      });
      await new Promise((resolve, reject) => {
        const finish = (error) => {
          clearTimeout(timer);
          signal?.removeEventListener("abort", abort);
          error ? reject(error) : resolve();
        };
        const abort = () => finish(new DOMException("Aborted", "AbortError"));
        const timer = setTimeout(() => finish(Error("Map timeout")), 8500);
        raw.once("load", () => finish());
        raw.once("error", () => finish(Error("Map unavailable")));
        signal?.addEventListener("abort", abort, { once: true });
      });
      raw.touchZoomRotate.disableRotation();
      raw.on("error", onTileError);
      return {
        renderer: "vector",
        getCenter: () => raw.getCenter(),
        setView: ([lat, lng], z) => raw.jumpTo({ center: [lng, lat], zoom: z }),
        on: (event, handler) =>
          raw.on(
            event,
            event === "click" ? (e) => handler({ latlng: e.lngLat }) : handler,
          ),
        getContainer: () => raw.getCanvas(),
        invalidateSize: () => raw.resize(),
        zoomIn: () => raw.zoomIn(),
        zoomOut: () => raw.zoomOut(),
        remove: () => raw.remove(),
        panTo: (p) => raw.easeTo({ center: [p.lng, p.lat] }),
      };
    } catch (error) {
      raw?.remove();
      if (signal?.aborted) throw error;
      container.replaceChildren();
    }
  }
  const module = await import("leaflet");
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const L = module.default || module;
  const raw = L.map(container, {
    scrollWheelZoom: "center",
    touchZoom: "center",
    zoomControl: false,
    minZoom: 10,
    maxZoom: 19,
  }).setView([latitude, longitude], zoom);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    referrerPolicy: "strict-origin-when-cross-origin",
  })
    .on("tileerror", onTileError)
    .addTo(raw);
  return {
    renderer: "raster",
    getCenter: () => raw.getCenter(),
    setView: (p, z) => raw.setView(p, z),
    on: (e, h) => raw.on(e, h),
    getContainer: () => raw.getContainer(),
    invalidateSize: () => raw.invalidateSize(),
    zoomIn: () => raw.zoomIn(),
    zoomOut: () => raw.zoomOut(),
    remove: () => raw.remove(),
    panTo: (p) => raw.panTo(p),
  };
}

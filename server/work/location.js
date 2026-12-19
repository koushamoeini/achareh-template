import { rateLimit } from "express-rate-limit";
import { categories, services } from "../catalog/catalog.js";
import { validPoint, parseLocation, latinDigits, serviceCity } from "../../shared/location.js";
import { validDistrict } from "../../shared/districts.js";
export function distanceKm(aLat, aLng, bLat, bLng) {
  const rad = (x) => (x * Math.PI) / 180,
    dLat = rad(bLat - aLat),
    dLng = rad(bLng - aLng),
    a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}
export function createReverseGeocoder({
  fetchImpl = fetch,
  baseUrl = "https://photon.komoot.io",
  now = Date.now,
} = {}) {
  const base = new URL(baseUrl);
  if (base.protocol !== "https:") throw Error("The geocoder requires HTTPS.");
  const cache = new Map(),
    pending = new Map();
  let nextRequest = 0;
  return async ({ city, latitude, longitude }) => {
    if (!validPoint(city, latitude, longitude))
      throw Object.assign(Error("موقعیت معتبر در محدوده شهر انتخاب کنید."), {
        status: 400,
      });
    const lat = Number(latitude.toFixed(4)),
      lng = Number(longitude.toFixed(4)),
      key = `${city}:${lat}:${lng}`,
      cached = cache.get(key);
    if (cached && cached.until > now()) return cached.value;
    if (pending.has(key)) return pending.get(key);
    if (now() < nextRequest)
      throw Object.assign(
        Error("کمی صبر کنید و دریافت نشانی را دوباره بزنید."),
        { status: 429 },
      );
    nextRequest = now() + 1200;
    const task = (async () => {
      const url = new URL("/reverse", base);
      url.search = new URLSearchParams({
        lat: String(lat),
        lon: String(lng),
        limit: "1",
        radius: "0.4",
        lang: "default",
      }).toString();
      const response = await fetchImpl(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Khaneyar/1.0 (+https://achareh.kmoeini.ir)",
        },
        redirect: "error",
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok)
        throw Error(
          "سرویس پیشنهاد نشانی در دسترس نیست. نشانی را دستی وارد کنید.",
        );
      const data = await response.json();
      const feature = data.features?.[0],
        p = feature?.properties || {},
        coords = feature?.geometry?.coordinates;
      const close =
        Array.isArray(coords) &&
        Number.isFinite(coords[0]) &&
        Number.isFinite(coords[1]) &&
        distanceKm(lat, lng, coords[1], coords[0]) < 0.6;
      const text = (v) =>
        typeof v === "string"
          ? v
              .replace(/[<>\x00-\x1f]/g, "")
              .trim()
              .slice(0, 120)
          : "";
      const neighborhood =
          close && p.countrycode === "IR" ? text(p.locality || p.district) : "",
        road =
          close && p.countrycode === "IR"
            ? text(p.street || (p.type === "street" ? p.name : ""))
            : "";
      const street = [city, neighborhood, road]
        .filter((x, i, a) => x && a.indexOf(x) === i)
        .join("، ");
      const value = {
        street: road || neighborhood ? street : "",
        neighborhood,
        source: "Photon / OpenStreetMap",
        approximate: true,
      };
      if (close && p.countrycode === "IR") {
        for (const field of [p.district, p.locality, p.suburb]) {
          const label = latinDigits(text(field));
          const number = label.match(/^(?:منطقه(?:\s+شهرداری)?|district|municipal district)\s+(\d{1,2})$/i);
          const district = number ? `منطقه ${Number(number[1])}` : label;
          if (validDistrict(city, district)) {
            value.district = district;
            break;
          }
        }
      }
      if (cache.size >= 300) cache.delete(cache.keys().next().value);
      cache.set(key, { until: now() + 86400000, value });
      return value;
    })();
    pending.set(key, task);
    try {
      return await task;
    } finally {
      pending.delete(key);
    }
  };
}
export function installLocation(
  app,
  db,
  auth,
  { geocoder = createReverseGeocoder() } = {},
) {
  db.exec(`CREATE TABLE IF NOT EXISTS user_address_districts (address_id TEXT PRIMARY KEY REFERENCES saved_addresses(id) ON DELETE CASCADE,district TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS user_location_preferences (user_id TEXT PRIMARY KEY REFERENCES users(id),address_id TEXT REFERENCES saved_addresses(id) ON DELETE SET NULL);
 CREATE TABLE IF NOT EXISTS service_providers (id TEXT PRIMARY KEY,name TEXT NOT NULL,city TEXT NOT NULL,latitude REAL NOT NULL,longitude REAL NOT NULL,coverage_km REAL NOT NULL CHECK(coverage_km>0),active INTEGER NOT NULL DEFAULT 1);
 CREATE TABLE IF NOT EXISTS provider_services (provider_id TEXT REFERENCES service_providers(id),service_id TEXT NOT NULL,PRIMARY KEY(provider_id,service_id));`);
  const readAddress = (id, userId) =>
    db
      .prepare(
        "SELECT id,title,city,latitude,longitude,street,plaque,unit,postal_code AS postalCode,(SELECT district FROM user_address_districts WHERE address_id=saved_addresses.id) AS district FROM saved_addresses WHERE id=? AND user_id=?",
      )
      .get(id, userId) || null;
  const limit = rateLimit({
    windowMs: 60000,
    limit: 15,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: "درخواست‌های موقعیت زیاد است. کمی بعد دوباره تلاش کنید.",
    },
  });
  app.post("/api/location/reverse", limit, async (req, res) => {
    try {
      res.json(await geocoder(req.body || {}));
    } catch (e) {
      res.status(e.status || 502).json({
        error: e.status
          ? e.message
          : "دریافت نشانی ممکن نشد. می‌توانید نشانی را دستی وارد کنید.",
      });
    }
  });
  app.get("/api/location/active", (req, res) => {
    const user = auth.session(req);
    if (user?.role === "professional")
      return res
        .status(403)
        .json({ error: "نشانی سفارش در حساب مشتری مدیریت می‌شود." });
    if (!user) return res.json({ address: null });
    const pref = db
      .prepare(
        "SELECT address_id FROM user_location_preferences WHERE user_id=?",
      )
      .get(user.id);
    res.json({ address: pref ? readAddress(pref.address_id, user.id) : null });
  });
  app.post("/api/location/active", auth.customer, (req, res) => {
    const id = req.body?.addressId;
    if (id === null) {
      db.prepare("DELETE FROM user_location_preferences WHERE user_id=?").run(
        req.user.id,
      );
      return res.json({ address: null });
    }
    if (typeof id !== "string")
      return res.status(400).json({ error: "نشانی را انتخاب کنید." });
    const address = readAddress(id, req.user.id);
    if (!address)
      return res.status(404).json({ error: "این نشانی در حساب شما پیدا نشد." });
    db.prepare(
      "INSERT INTO user_location_preferences VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET address_id=excluded.address_id",
    ).run(req.user.id, id);
    res.json({ address });
  });
  app.patch("/api/addresses/:id", auth.customer, (req, res) => {
    const previous = readAddress(req.params.id, req.user.id);
    if (!previous) return res.status(404).json({ error: "نشانی پیدا نشد." });
    let a;
    try {
      a = parseLocation(req.body);
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
    if (a.city !== serviceCity)
      return res.status(400).json({ error: "ثبت نشانی فقط در تهران امکان‌پذیر است." });
    if (req.body.district && !validDistrict(a.city, req.body.district))
      return res.status(400).json({ error: "منطقه شهر را بررسی کنید." });
    const title =
      typeof req.body.title === "string"
        ? req.body.title.trim().slice(0, 40)
        : "نشانی من";
    db.prepare(
      "UPDATE saved_addresses SET title=?,city=?,latitude=?,longitude=?,street=?,plaque=?,unit=?,postal_code=? WHERE id=? AND user_id=?",
    ).run(
      title || "نشانی من",
      a.city,
      a.latitude,
      a.longitude,
      a.street,
      a.plaque,
      a.unit,
      a.postalCode,
      req.params.id,
      req.user.id,
    );
    if (req.body.district)
      db.prepare(
        "INSERT INTO user_address_districts VALUES (?,?) ON CONFLICT(address_id) DO UPDATE SET district=excluded.district",
      ).run(req.params.id, req.body.district);
    else if (req.body.district !== undefined || previous.city !== a.city)
      db.prepare("DELETE FROM user_address_districts WHERE address_id=?").run(
        req.params.id,
      );
    res.json(readAddress(req.params.id, req.user.id));
  });
  app.post("/api/location/nearby", (req, res) => {
    const { city, latitude, longitude } = req.body || {};
    if (!validPoint(city, latitude, longitude))
      return res
        .status(400)
        .json({ error: "ابتدا یک نشانی معتبر انتخاب کنید." });
    const providers = db
      .prepare(
        "SELECT id,name,latitude,longitude,coverage_km FROM service_providers WHERE active=1 AND city=? LIMIT 500",
      )
      .all(city)
      .map((p) => ({
        ...p,
        distanceKm: distanceKm(latitude, longitude, p.latitude, p.longitude),
      }))
      .filter((p) => p.distanceKm <= p.coverage_km)
      .sort((a, b) => a.distanceKm - b.distanceKm);
    const matches = new Map();
    for (const p of providers)
      for (const { service_id } of db
        .prepare("SELECT service_id FROM provider_services WHERE provider_id=?")
        .all(p.id)) {
        if (!services.some((s) => s.id === service_id)) continue;
        const entry = matches.get(service_id) || [];
        entry.push({
          id: p.id,
          name: p.name,
          distanceKm: Math.round(p.distanceKm * 10) / 10,
        });
        matches.set(service_id, entry);
      }
    const available = services.filter((s) => matches.has(s.id));
    const hasCoverage = available.length > 0;
    const groups = categories
      .filter((c) => c.id !== "all")
      .map((c) => ({
        ...c,
        services: (hasCoverage ? available : services)
          .filter((s) => s.category === c.id)
          .map((s) => ({ ...s, providers: matches.get(s.id) || [] })),
      }))
      .filter((c) => c.services.length);
    res.json({
      city,
      scope: hasCoverage ? "coverage" : "city_catalog",
      providerCount: providers.filter((p) =>
        [...matches.values()].some((list) => list.some((x) => x.id === p.id)),
      ).length,
      groups,
    });
  });
}

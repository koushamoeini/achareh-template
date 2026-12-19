import { randomUUID } from "node:crypto";

function validate(body) {
  const fields = [
    ["sponsor", 80],
    ["title", 100],
    ["message", 240],
    ["url", 1000],
    ["cta", 35],
  ];
  const values = fields.map(([key, max]) => {
    const value = typeof body?.[key] === "string" ? body[key].trim() : "";
    if (!value || value.length > max)
      throw Error("متن و نشانی لینک تبلیغ را بررسی کنید.");
    return value;
  });
  let url;
  try {
    url = new URL(values[3]);
  } catch {
    throw Error("نشانی لینک باید یک آدرس معتبر HTTPS باشد.");
  }
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("نشانی لینک باید یک آدرس معتبر HTTPS باشد.");
  values[3] = url.href;
  const { placement, enabled, starts_at = null, ends_at = null } = body;
  const validDate = (n) =>
    n === null || (Number.isSafeInteger(n) && n > 0 && n <= 4102444800000);
  if (
    !["banner", "popup"].includes(placement) ||
    typeof enabled !== "boolean" ||
    !validDate(starts_at) ||
    !validDate(ends_at) ||
    (starts_at !== null && ends_at !== null && ends_at <= starts_at)
  ) {
    throw Error("جایگاه، وضعیت و بازه نمایش تبلیغ را بررسی کنید.");
  }
  return [...values, placement, Number(enabled), starts_at, ends_at];
}

export function installAdvertising(app, db, auth) {
  db.exec(`CREATE TABLE IF NOT EXISTS ad_campaigns (
    id TEXT PRIMARY KEY, sponsor TEXT NOT NULL, title TEXT NOT NULL,
    message TEXT NOT NULL, url TEXT NOT NULL, cta TEXT NOT NULL,
    placement TEXT NOT NULL CHECK (placement IN ('banner','popup')),
    enabled INTEGER NOT NULL CHECK (enabled IN (0,1)), starts_at INTEGER,
    ends_at INTEGER, updated_at INTEGER NOT NULL
  )`);
  const select = db.prepare(
    "SELECT * FROM ad_campaigns ORDER BY updated_at DESC, id",
  );
  const active =
    db.prepare(`SELECT id,sponsor,title,message,url,cta,placement FROM ad_campaigns
    WHERE placement=? AND enabled=1 AND (starts_at IS NULL OR starts_at<=?)
    AND (ends_at IS NULL OR ends_at>?) ORDER BY updated_at DESC, id LIMIT 1`);
  const byId = db.prepare("SELECT * FROM ad_campaigns WHERE id=?");
  const insert = db.prepare(
    "INSERT INTO ad_campaigns VALUES (?,?,?,?,?,?,?,?,?,?,?)",
  );
  const update =
    db.prepare(`UPDATE ad_campaigns SET sponsor=?,title=?,message=?,url=?,cta=?,
    placement=?,enabled=?,starts_at=?,ends_at=?,updated_at=? WHERE id=?`);
  const remove = db.prepare("DELETE FROM ad_campaigns WHERE id=?");
  app.get("/api/ads", (_req, res) => {
    const now = Date.now();
    res.json({
      banner: active.get("banner", now, now) || null,
      popup: active.get("popup", now, now) || null,
    });
  });
  app.get("/api/admin/ads", auth.admin, (_req, res) => res.json(select.all()));
  function save(req, res) {
    const existing = req.params.id;
    if (existing && !byId.get(existing))
      return res.status(404).json({ error: "تبلیغ پیدا نشد." });
    let fields;
    try {
      fields = validate(req.body);
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
    const id = existing || randomUUID();
    if (existing) update.run(...fields, Date.now(), id);
    else insert.run(id, ...fields, Date.now());
    res.status(existing ? 200 : 201).json(byId.get(id));
  }
  app.post("/api/admin/ads", auth.admin, save);
  app.put("/api/admin/ads/:id", auth.admin, save);
  app.delete("/api/admin/ads/:id", auth.admin, (req, res) => {
    if (!remove.run(req.params.id).changes)
      return res.status(404).json({ error: "تبلیغ پیدا نشد." });
    res.json({ ok: true });
  });
}

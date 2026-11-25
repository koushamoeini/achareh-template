import { randomUUID } from "node:crypto";
import { serviceName } from "./catalog.js";

const withName = (row) => ({
  ...row,
  serviceName: serviceName(row.service) || row.service,
});

export function installAssignments(app, db, auth) {
  db.exec(`CREATE TABLE IF NOT EXISTS order_assignments (
    id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id),
    professional_id TEXT NOT NULL REFERENCES professional_profiles(user_id),
    assigned_at TEXT NOT NULL, ended_at TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_current_assignment ON order_assignments(booking_id) WHERE ended_at IS NULL;
  CREATE INDEX IF NOT EXISTS assignments_by_professional ON order_assignments(professional_id,assigned_at);`);
  const rows = db.prepare(`SELECT b.id,b.service,b.city,b.date,d.slot,d.status,
    a.professional_id AS professionalId,u.name AS professionalName
    FROM bookings b JOIN order_details d ON d.booking_id=b.id
    JOIN user_orders o ON o.booking_id=b.id
    LEFT JOIN order_assignments a ON a.booking_id=b.id AND a.ended_at IS NULL
    LEFT JOIN users u ON u.id=a.professional_id
    WHERE d.status='paid' ORDER BY b.created_at DESC,b.id`);
  const order =
    db.prepare(`SELECT b.id,b.service,b.city FROM bookings b JOIN order_details d ON d.booking_id=b.id
    JOIN user_orders o ON o.booking_id=b.id WHERE b.id=? AND d.status='paid'`);
  const candidates =
    db.prepare(`SELECT u.id,u.name FROM professional_profiles p JOIN users u ON u.id=p.user_id
    WHERE p.city=? AND p.accepting=1 AND u.role='professional'
    AND EXISTS (SELECT 1 FROM specialist_details s WHERE s.user_id=p.user_id AND s.review_state='approved' AND s.national_id IS NOT NULL AND (SELECT COUNT(*) FROM specialist_documents d WHERE d.user_id=s.user_id)=2)
    AND EXISTS (SELECT 1 FROM json_each(p.specialties) WHERE value=?) ORDER BY u.name,u.id`);
  const eligible =
    db.prepare(`SELECT 1 FROM professional_profiles p JOIN users u ON u.id=p.user_id
    WHERE p.user_id=? AND p.city=? AND p.accepting=1 AND u.role='professional'
    AND EXISTS (SELECT 1 FROM specialist_details s WHERE s.user_id=p.user_id AND s.review_state='approved' AND s.national_id IS NOT NULL AND (SELECT COUNT(*) FROM specialist_documents d WHERE d.user_id=s.user_id)=2)
    AND EXISTS (SELECT 1 FROM json_each(p.specialties) WHERE value=?)`);
  const current = db.prepare(
    "SELECT professional_id FROM order_assignments WHERE booking_id=? AND ended_at IS NULL",
  );
  const end = db.prepare(
    "UPDATE order_assignments SET ended_at=? WHERE booking_id=? AND ended_at IS NULL",
  );
  const add = db.prepare("INSERT INTO order_assignments VALUES (?,?,?,?,NULL)");
  const history =
    db.prepare(`SELECT a.id AS assignmentId,b.id,b.service,b.city,b.date,d.slot,d.status,
    a.assigned_at AS assignedAt,a.ended_at AS endedAt
    FROM order_assignments a JOIN bookings b ON b.id=a.booking_id JOIN order_details d ON d.booking_id=b.id
    WHERE a.professional_id=? ORDER BY a.assigned_at DESC,a.rowid DESC`);

  app.get("/api/professional/orders", auth.professional, (req, res) =>
    res.json(history.all(req.user.id).map(withName)),
  );
  app.get("/api/admin/orders", auth.admin, (_req, res) =>
    res.json(rows.all().map(withName)),
  );
  app.get("/api/admin/orders/:id/candidates", auth.admin, (req, res) => {
    const booking = order.get(req.params.id);
    if (!booking)
      return res.status(404).json({ error: "سفارش پرداخت‌شده پیدا نشد." });
    res.json(candidates.all(booking.city, booking.service));
  });
  app.put("/api/admin/orders/:id/assignment", auth.admin, (req, res) => {
    const { id } = req.params;
    const professionalId = req.body?.professionalId;
    if (typeof professionalId !== "string")
      return res.status(400).json({ error: "متخصص را انتخاب کنید." });
    db.exec("BEGIN IMMEDIATE");
    try {
      const booking = order.get(id);
      if (!booking) {
        db.exec("ROLLBACK");
        return res.status(404).json({ error: "سفارش پرداخت‌شده پیدا نشد." });
      }
      if (current.get(id)?.professional_id !== professionalId) {
        if (!eligible.get(professionalId, booking.city, booking.service)) {
          db.exec("ROLLBACK");
          return res.status(400).json({
            error: "متخصص باید برای این تخصص در شهر سفارش آماده پذیرش باشد.",
          });
        }
        const now = new Date().toISOString();
        end.run(now, id);
        add.run(randomUUID(), id, professionalId, now);
      }
      db.exec("COMMIT");
      res.json({ ok: true });
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  });
}

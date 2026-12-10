const express = require("express");
const db = require("../db");
const { auth, requireRole, resolveSalon, requireSalon } = require("../middleware/auth");
const { parsePagination, pageMeta } = require("../utils/pagination");
const { logAudit } = require("../utils/audit");
const r = express.Router();
r.use(auth, resolveSalon, requireSalon);

function toMinutes(t) { const [h, m] = String(t).split(":").map(Number); return h * 60 + (m || 0); }
function getAppointment(id, salonId) {
  return db.prepare(`SELECT a.*, c.full_name AS client_name, s.name AS service_name, st.name AS staff_name
    FROM appointments a JOIN clients c ON c.id = a.client_id
    JOIN services s ON s.id = a.service_id LEFT JOIN staff st ON st.id = a.staff_id
    WHERE a.id = ? AND a.salon_id = ?`).get(id, salonId);
}

// List appointments with server-side pagination + filters (date, status, stylist, client).
r.get("/", (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const cond = ["a.salon_id = ?"], params = [req.salonId];
  if (req.query.date) { cond.push("a.appointment_date = ?"); params.push(req.query.date); }
  if (req.query.from) { cond.push("a.appointment_date >= ?"); params.push(req.query.from); }
  if (req.query.to) { cond.push("a.appointment_date <= ?"); params.push(req.query.to); }
  if (req.query.status) { cond.push("a.status = ?"); params.push(req.query.status); }
  if (req.query.staff_id) { cond.push("a.staff_id = ?"); params.push(Number(req.query.staff_id)); }
  if (req.query.client_id) { cond.push("a.client_id = ?"); params.push(Number(req.query.client_id)); }
  if (req.query.search) {
    cond.push("(c.full_name LIKE ? OR s.name LIKE ?)");
    const s = "%" + req.query.search + "%"; params.push(s, s);
  }
  const where = "WHERE " + cond.join(" AND ");
  const total = db.prepare(`SELECT COUNT(*) c FROM appointments a
    JOIN clients c ON c.id = a.client_id JOIN services s ON s.id = a.service_id ${where}`).get(...params).c;
  const rows = db.prepare(`SELECT a.*, c.full_name AS client_name, s.name AS service_name, st.name AS staff_name
    FROM appointments a JOIN clients c ON c.id = a.client_id
    JOIN services s ON s.id = a.service_id LEFT JOIN staff st ON st.id = a.staff_id
    ${where} ORDER BY a.appointment_date DESC, a.start_time DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
  res.json({ data: rows, meta: pageMeta(total, page, limit) });
});

// Today's appointment book (calendar list for the front desk).
r.get("/today", (req, res) => {
  const today = req.query.date || new Date().toISOString().slice(0, 10);
  const rows = db.prepare(`SELECT a.*, c.full_name AS client_name, c.phone AS client_phone, s.name AS service_name, st.name AS staff_name
    FROM appointments a JOIN clients c ON c.id = a.client_id
    JOIN services s ON s.id = a.service_id LEFT JOIN staff st ON st.id = a.staff_id
    WHERE a.salon_id = ? AND a.appointment_date = ? ORDER BY a.start_time`).all(req.salonId, today);
  res.json({ data: rows, date: today });
});

// Book an appointment. Rejects double-booking the same stylist at an overlapping time.
r.post("/", requireRole("super_admin", "salon_admin", "staff"), (req, res) => {
  const b = req.body || {};
  if (!b.client_id || !b.service_id || !b.appointment_date || !b.start_time)
    return res.status(400).json({ error: "client_id, service_id, appointment_date, start_time required" });
  const client = db.prepare("SELECT id FROM clients WHERE id = ? AND salon_id = ?").get(b.client_id, req.salonId);
  if (!client) return res.status(404).json({ error: "Client not found in this salon" });
  const service = db.prepare("SELECT * FROM services WHERE id = ? AND salon_id = ?").get(b.service_id, req.salonId);
  if (!service) return res.status(404).json({ error: "Service not found in this salon" });
  let staff = null;
  if (b.staff_id) {
    staff = db.prepare("SELECT * FROM staff WHERE id = ? AND salon_id = ?").get(b.staff_id, req.salonId);
    if (!staff) return res.status(404).json({ error: "Staff member not found in this salon" });
    // Overlap check: same stylist, same date, overlapping time window.
    const start = toMinutes(b.start_time);
    const dur = Number(b.duration_minutes) || service.duration_minutes;
    const clash = db.prepare("SELECT start_time, duration_minutes FROM appointments WHERE salon_id = ? AND staff_id = ? AND appointment_date = ? AND status IN ('booked','completed')")
      .all(req.salonId, staff.id, b.appointment_date)
      .find(a => start < toMinutes(a.start_time) + a.duration_minutes && toMinutes(a.start_time) < start + dur);
    if (clash) return res.status(409).json({ error: `Stylist is already booked at ${clash.start_time} on that day` });
  }
  const price = b.price !== undefined ? Number(b.price) : service.price;
  const duration = Number(b.duration_minutes) || service.duration_minutes;
  const ins = db.prepare(`INSERT INTO appointments
    (salon_id, client_id, service_id, staff_id, appointment_date, start_time, duration_minutes, price, status, notes)
    VALUES (?,?,?,?,?,?,?,?,?,?)`).run(req.salonId, b.client_id, b.service_id, b.staff_id || null,
    b.appointment_date, b.start_time, duration, price, b.status || "booked", b.notes || null);
  const appt = getAppointment(ins.lastInsertRowid, req.salonId);
  logAudit({ salon_id: req.salonId, client_id: b.client_id, entity_type: "appointment", entity_id: appt.id,
    action: "create", field_name: "appointment",
    new_value: `${service.name} on ${b.appointment_date} ${b.start_time} (${appt.status})`, user: req.user });
  res.status(201).json(appt);
});

r.get("/:id", (req, res) => {
  const a = getAppointment(req.params.id, req.salonId);
  if (!a) return res.status(404).json({ error: "Appointment not found in this salon" });
  res.json(a);
});

// Update appointment (reschedule, reassign stylist, change status). Status changes are audited.
r.put("/:id", requireRole("super_admin", "salon_admin", "staff"), (req, res) => {
  const cur = db.prepare("SELECT * FROM appointments WHERE id = ? AND salon_id = ?").get(req.params.id, req.salonId);
  if (!cur) return res.status(404).json({ error: "Appointment not found" });
  const next = { ...cur };
  ["service_id","staff_id","appointment_date","start_time","duration_minutes","price","status","notes"]
    .forEach(f => { if (req.body[f] !== undefined) next[f] = req.body[f]; });
  db.prepare(`UPDATE appointments SET service_id=?, staff_id=?, appointment_date=?, start_time=?,
    duration_minutes=?, price=?, status=?, notes=?, updated_at=datetime('now') WHERE id=?`)
    .run(next.service_id, next.staff_id, next.appointment_date, next.start_time,
      Number(next.duration_minutes), Number(next.price), next.status, next.notes, cur.id);
  if (next.status !== cur.status)
    logAudit({ salon_id: req.salonId, client_id: cur.client_id, entity_type: "appointment", entity_id: cur.id,
      action: "status_change", field_name: "appointment_status", old_value: cur.status, new_value: next.status, user: req.user });
  res.json(getAppointment(cur.id, req.salonId));
});

// Quick status change: /appointments/:id/status { status: "completed" | "cancelled" | "no-show" | "booked" }
r.post("/:id/status", requireRole("super_admin", "salon_admin", "staff"), (req, res) => {
  const cur = db.prepare("SELECT * FROM appointments WHERE id = ? AND salon_id = ?").get(req.params.id, req.salonId);
  if (!cur) return res.status(404).json({ error: "Appointment not found" });
  const status = req.body.status;
  if (!["booked","completed","cancelled","no-show"].includes(status))
    return res.status(400).json({ error: "status must be booked, completed, cancelled or no-show" });
  db.prepare("UPDATE appointments SET status=?, updated_at=datetime('now') WHERE id=?").run(status, cur.id);
  logAudit({ salon_id: req.salonId, client_id: cur.client_id, entity_type: "appointment", entity_id: cur.id,
    action: "status_change", field_name: "appointment_status", old_value: cur.status, new_value: status, user: req.user });
  res.json(getAppointment(cur.id, req.salonId));
});

r.delete("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  const cur = db.prepare("SELECT * FROM appointments WHERE id = ? AND salon_id = ?").get(req.params.id, req.salonId);
  if (!cur) return res.status(404).json({ error: "Appointment not found" });
  db.prepare("UPDATE appointments SET status='cancelled', updated_at=datetime('now') WHERE id=?").run(cur.id);
  logAudit({ salon_id: req.salonId, client_id: cur.client_id, entity_type: "appointment", entity_id: cur.id,
    action: "status_change", field_name: "appointment_status", old_value: cur.status, new_value: "cancelled", user: req.user });
  res.json({ ok: true });
});
module.exports = r;

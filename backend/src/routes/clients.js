const express = require("express");
const db = require("../db");
const { auth, requireRole, resolveSalon, requireSalon } = require("../middleware/auth");
const { parsePagination, pageMeta } = require("../utils/pagination");
const { withSettlement } = require("../utils/settlement");
const { logAudit, diffAndLog } = require("../utils/audit");
const r = express.Router();
r.use(auth, resolveSalon, requireSalon);

function addDays(dateStr, days) {
  const d = new Date(dateStr + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function getClient(id, salonId) {
  return db.prepare(`SELECT c.*, p.name AS package_name FROM clients c
    LEFT JOIN packages p ON p.id = c.package_id WHERE c.id = ? AND c.salon_id = ?`).get(id, salonId);
}

// List clients (column/row table data) with server-side pagination + filters.
r.get("/", (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const cond = ["c.salon_id = ?"], params = [req.salonId];
  if (req.query.status) { cond.push("c.status = ?"); params.push(req.query.status); }
  if (req.query.package_id) { cond.push("c.package_id = ?"); params.push(Number(req.query.package_id)); }
  if (req.query.search) {
    cond.push("(c.full_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?)");
    const s = "%" + req.query.search + "%"; params.push(s, s, s);
  }
  if (req.query.from) { cond.push("c.join_date >= ?"); params.push(req.query.from); }
  if (req.query.to) { cond.push("c.join_date <= ?"); params.push(req.query.to); }
  const where = "WHERE " + cond.join(" AND ");
  const total = db.prepare(`SELECT COUNT(*) c FROM clients c ${where}`).get(...params).c;
  const rows = db.prepare(`SELECT c.*, p.name AS package_name FROM clients c
    LEFT JOIN packages p ON p.id = c.package_id ${where}
    ORDER BY c.id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
  res.json({ data: rows.map(withSettlement), meta: pageMeta(total, page, limit) });
});

// Client onboarding: join date + package drive fee, cycle and next due date.
r.post("/", requireRole("super_admin", "salon_admin", "staff"), (req, res) => {
  const b = req.body || {};
  if (!b.full_name) return res.status(400).json({ error: "full_name required" });
  const join = b.join_date || new Date().toISOString().slice(0, 10);
  let pkg = null;
  if (b.package_id) pkg = db.prepare("SELECT * FROM packages WHERE id = ? AND salon_id = ?").get(b.package_id, req.salonId);
  const duration = pkg ? pkg.duration_days : 30;
  const fee = b.fee_amount !== undefined ? Number(b.fee_amount) : (pkg ? pkg.price : 0);
  const nextDue = b.next_due_date || addDays(join, duration);
  const ins = db.prepare(`INSERT INTO clients
    (salon_id, package_id, full_name, email, phone, gender, date_of_birth, address,
     emergency_contact_name, emergency_contact_phone, join_date, cycle_start_date,
     fee_amount, fee_paid_date, next_due_date, status, notes)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    req.salonId, b.package_id || null, b.full_name, b.email || null, b.phone || null,
    b.gender || null, b.date_of_birth || null, b.address || null,
    b.emergency_contact_name || null, b.emergency_contact_phone || null,
    join, join, fee, b.fee_paid_date || null, nextDue, b.status || "active", b.notes || null);
  const client = getClient(ins.lastInsertRowid, req.salonId);
  logAudit({ salon_id: req.salonId, client_id: client.id, action: "create", new_value: client.full_name, user: req.user });
  // Optional initial payment at onboarding (fee paid on join date).
  if (Number(b.initial_payment) > 0) {
    recordPayment(client, { amount: Number(b.initial_payment), payment_date: b.fee_paid_date || join, method: b.payment_method || "cash" }, req.user);
  }
  res.status(201).json(withSettlement(getClient(client.id, req.salonId)));
});

r.get("/:id", (req, res) => {
  const c = getClient(req.params.id, req.salonId);
  if (!c) return res.status(404).json({ error: "Client not found in this salon" });
  const payments = db.prepare("SELECT * FROM payments WHERE client_id = ? ORDER BY payment_date DESC, id DESC").all(c.id);
  const appointments = db.prepare(`SELECT a.*, s.name AS service_name, st.name AS staff_name FROM appointments a
    LEFT JOIN services s ON s.id = a.service_id LEFT JOIN staff st ON st.id = a.staff_id
    WHERE a.client_id = ? ORDER BY a.appointment_date DESC, a.start_time DESC`).all(c.id);
  res.json({ ...withSettlement(c), payments, appointments });
});

// Admin edit: every changed field is written to audit_logs (old -> new, who, when).
r.put("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  const cur = getClient(req.params.id, req.salonId);
  if (!cur) return res.status(404).json({ error: "Client not found in this salon" });
  const fields = ["full_name","email","phone","gender","date_of_birth","address",
    "emergency_contact_name","emergency_contact_phone","package_id","join_date",
    "fee_amount","fee_paid_date","next_due_date","status","notes"];
  const next = { ...cur };
  fields.forEach(f => { if (req.body[f] !== undefined) next[f] = req.body[f]; });
  db.prepare(`UPDATE clients SET full_name=?,email=?,phone=?,gender=?,date_of_birth=?,address=?,
    emergency_contact_name=?,emergency_contact_phone=?,package_id=?,join_date=?,fee_amount=?,
    fee_paid_date=?,next_due_date=?,status=?,notes=?,updated_at=datetime('now') WHERE id=? AND salon_id=?`)
    .run(next.full_name, next.email, next.phone, next.gender, next.date_of_birth, next.address,
      next.emergency_contact_name, next.emergency_contact_phone, next.package_id, next.join_date,
      Number(next.fee_amount), next.fee_paid_date, next.next_due_date, next.status, next.notes, cur.id, req.salonId);
  const updated = getClient(cur.id, req.salonId);
  const changes = diffAndLog(cur, updated, req.user);
  res.json({ ...withSettlement(updated), changes });
});

r.delete("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  const cur = getClient(req.params.id, req.salonId);
  if (!cur) return res.status(404).json({ error: "Client not found" });
  db.prepare("UPDATE clients SET status='cancelled', updated_at=datetime('now') WHERE id=?").run(cur.id);
  logAudit({ salon_id: req.salonId, client_id: cur.id, action: "status_change", field_name: "status", old_value: cur.status, new_value: "cancelled", user: req.user });
  res.json({ ok: true });
});

// Renew: start a new package billing cycle from the payment date.
r.post("/:id/renew", requireRole("super_admin", "salon_admin", "staff"), (req, res) => {
  const cur = getClient(req.params.id, req.salonId);
  if (!cur) return res.status(404).json({ error: "Client not found" });
  const pkg = cur.package_id ? db.prepare("SELECT * FROM packages WHERE id=?").get(cur.package_id) : null;
  const start = req.body.start_date || new Date().toISOString().slice(0, 10);
  const fee = req.body.fee_amount !== undefined ? Number(req.body.fee_amount) : (pkg ? pkg.price : cur.fee_amount);
  const nextDue = addDays(start, pkg ? pkg.duration_days : 30);
  db.prepare("UPDATE clients SET cycle_start_date=?, next_due_date=?, fee_amount=?, status='active', fee_paid_date=?, updated_at=datetime('now') WHERE id=?")
    .run(start, nextDue, fee, start, cur.id);
  logAudit({ salon_id: req.salonId, client_id: cur.id, action: "renew", field_name: "next_due_date", old_value: cur.next_due_date, new_value: nextDue, user: req.user });
  if (Number(req.body.amount) > 0)
    recordPayment(getClient(cur.id, req.salonId), { amount: Number(req.body.amount), payment_date: start, method: req.body.method || "cash" }, req.user);
  res.json(withSettlement(getClient(cur.id, req.salonId)));
});

// History block: full audit trail for this client, newest first.
r.get("/:id/history", (req, res) => {
  const c = getClient(req.params.id, req.salonId);
  if (!c) return res.status(404).json({ error: "Client not found in this salon" });
  const { page, limit, offset } = parsePagination(req);
  const total = db.prepare("SELECT COUNT(*) c FROM audit_logs WHERE client_id = ?").get(c.id).c;
  const rows = db.prepare("SELECT * FROM audit_logs WHERE client_id = ? ORDER BY id DESC LIMIT ? OFFSET ?").all(c.id, limit, offset);
  res.json({ data: rows, meta: pageMeta(total, page, limit) });
});
r.get("/:id/payments", (req, res) => {
  const c = getClient(req.params.id, req.salonId);
  if (!c) return res.status(404).json({ error: "Client not found in this salon" });
  res.json({ data: db.prepare("SELECT * FROM payments WHERE client_id = ? ORDER BY payment_date DESC, id DESC").all(c.id) });
});
r.get("/:id/appointments", (req, res) => {
  const c = getClient(req.params.id, req.salonId);
  if (!c) return res.status(404).json({ error: "Client not found in this salon" });
  res.json({ data: db.prepare(`SELECT a.*, s.name AS service_name, st.name AS staff_name FROM appointments a
    LEFT JOIN services s ON s.id = a.service_id LEFT JOIN staff st ON st.id = a.staff_id
    WHERE a.client_id = ? ORDER BY a.appointment_date DESC, a.start_time DESC`).all(c.id) });
});

// Shared settlement-aware payment recorder (also used by payments route via require cycle-safe export).
function recordPayment(client, { amount, payment_date, method = "cash", notes = null, appointment_id = null }, user) {
  const invoice = "INV-" + client.salon_id + "-" + Date.now().toString(36).toUpperCase() + "-" + client.id;
  const ins = db.prepare(`INSERT INTO payments
    (salon_id, client_id, appointment_id, package_id, invoice_no, amount, payment_date, method, period_from, period_to, notes, recorded_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(client.salon_id, client.id, appointment_id, client.package_id, invoice, amount, payment_date, method,
    client.cycle_start_date, client.next_due_date, notes, user ? user.id : null);
  // Recompute settlement AFTER insert, then stamp the payment row.
  const { computeSettlement } = require("../utils/settlement");
  const s = computeSettlement(client);
  db.prepare("UPDATE payments SET balance_after = ?, settlement_status = ? WHERE id = ?")
    .run(s.balance_due, s.balance_due === 0 ? "settled" : "partial", ins.lastInsertRowid);
  if (s.balance_due === 0)
    db.prepare("UPDATE clients SET fee_paid_date = ? WHERE id = ?").run(payment_date, client.id);
  logAudit({ salon_id: client.salon_id, client_id: client.id, action: "payment",
    field_name: "payment", new_value: `${amount} via ${method} on ${payment_date} (${invoice}) balance_after=${s.balance_due}`, user });
  return db.prepare("SELECT * FROM payments WHERE id = ?").get(ins.lastInsertRowid);
}
// Bulk import (real-salon onboarding): POST { rows: [{full_name, email, phone, package_name|package_id, join_date, fee_amount, ...}] }
// Use clients-import-template.csv as the column guide. Each imported client gets a create audit entry.
r.post("/import", requireRole("super_admin", "salon_admin"), (req, res) => {
  const rows = (req.body && req.body.rows) || [];
  if (!Array.isArray(rows) || rows.length === 0) return res.status(400).json({ error: "rows[] required" });
  let imported = 0; const errors = [];
  const tx = db.transaction(() => {
    rows.forEach((b, i) => {
      if (!b.full_name) { errors.push({ row: i + 1, error: "full_name missing" }); return; }
      let pkg = null;
      if (b.package_id) pkg = db.prepare("SELECT * FROM packages WHERE id=? AND salon_id=?").get(b.package_id, req.salonId);
      if (!pkg && b.package_name) pkg = db.prepare("SELECT * FROM packages WHERE salon_id=? AND name=?").get(req.salonId, b.package_name);
      const join = b.join_date || new Date().toISOString().slice(0, 10);
      const fee = b.fee_amount !== undefined && b.fee_amount !== "" ? Number(b.fee_amount) : (pkg ? pkg.price : 0);
      const nextDue = b.next_due_date || addDays(join, pkg ? pkg.duration_days : 30);
      const ins = db.prepare(`INSERT INTO clients (salon_id,package_id,full_name,email,phone,gender,address,emergency_contact_name,emergency_contact_phone,join_date,cycle_start_date,fee_amount,fee_paid_date,next_due_date,status,notes)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(req.salonId, pkg ? pkg.id : null, b.full_name, b.email || null, b.phone || null, b.gender || null, b.address || null,
        b.emergency_contact_name || null, b.emergency_contact_phone || null, join, join, fee, b.fee_paid_date || null, nextDue, b.status || "active", b.notes || null);
      logAudit({ salon_id: req.salonId, client_id: ins.lastInsertRowid, action: "create", new_value: "Imported: " + b.full_name, user: req.user });
      imported++;
    });
  });
  tx(); res.status(201).json({ imported, errors });
});
r.recordPayment = recordPayment;
module.exports = r;

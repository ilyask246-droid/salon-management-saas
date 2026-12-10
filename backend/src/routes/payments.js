const express = require("express");
const db = require("../db");
const { auth, requireRole, resolveSalon, requireSalon } = require("../middleware/auth");
const { parsePagination, pageMeta } = require("../utils/pagination");
const clientsRoute = require("./clients");
const r = express.Router();
r.use(auth, resolveSalon, requireSalon);

r.get("/", (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const cond = ["p.salon_id = ?"], params = [req.salonId];
  if (req.query.client_id) { cond.push("p.client_id = ?"); params.push(Number(req.query.client_id)); }
  if (req.query.appointment_id) { cond.push("p.appointment_id = ?"); params.push(Number(req.query.appointment_id)); }
  if (req.query.method) { cond.push("p.method = ?"); params.push(req.query.method); }
  if (req.query.from) { cond.push("p.payment_date >= ?"); params.push(req.query.from); }
  if (req.query.to) { cond.push("p.payment_date <= ?"); params.push(req.query.to); }
  if (req.query.settlement_status) { cond.push("p.settlement_status = ?"); params.push(req.query.settlement_status); }
  const where = "WHERE " + cond.join(" AND ");
  const total = db.prepare(`SELECT COUNT(*) c FROM payments p ${where}`).get(...params).c;
  const sum = db.prepare(`SELECT COALESCE(SUM(amount),0) s FROM payments p ${where}`).get(...params).s;
  const rows = db.prepare(`SELECT p.*, c.full_name AS client_name FROM payments p
    JOIN clients c ON c.id = p.client_id ${where} ORDER BY p.payment_date DESC, p.id DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);
  res.json({ data: rows, meta: { ...pageMeta(total, page, limit), total_amount: sum } });
});

// Record a payment with settlement: partial payments leave a balance;
// when cumulative cycle payments reach the fee, status becomes "settled".
r.post("/", requireRole("super_admin", "salon_admin", "staff"), (req, res) => {
  const { client_id, amount, payment_date, method, notes, appointment_id } = req.body || {};
  if (!client_id || !(Number(amount) > 0)) return res.status(400).json({ error: "client_id and positive amount required" });
  const client = db.prepare("SELECT * FROM clients WHERE id = ? AND salon_id = ?").get(client_id, req.salonId);
  if (!client) return res.status(404).json({ error: "Client not found in this salon" });
  if (appointment_id) {
    const appt = db.prepare("SELECT id FROM appointments WHERE id = ? AND salon_id = ? AND client_id = ?").get(appointment_id, req.salonId, client_id);
    if (!appt) return res.status(404).json({ error: "Appointment not found for this client" });
  }
  const payment = clientsRoute.recordPayment(client, {
    amount: Number(amount), payment_date: payment_date || new Date().toISOString().slice(0, 10),
    method: method || "cash", notes: notes || null, appointment_id: appointment_id || null }, req.user);
  const { withSettlement } = require("../utils/settlement");
  res.status(201).json({ payment, client: withSettlement(db.prepare("SELECT * FROM clients WHERE id = ?").get(client.id)) });
});
r.get("/:id", (req, res) => {
  const p = db.prepare("SELECT p.*, c.full_name AS client_name FROM payments p JOIN clients c ON c.id=p.client_id WHERE p.id=? AND p.salon_id=?").get(req.params.id, req.salonId);
  if (!p) return res.status(404).json({ error: "Payment not found" });
  res.json(p);
});
r.delete("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  db.prepare("DELETE FROM payments WHERE id = ? AND salon_id = ?").run(req.params.id, req.salonId);
  res.json({ ok: true });
});
module.exports = r;

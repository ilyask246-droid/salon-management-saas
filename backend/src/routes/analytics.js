const express = require("express");
const db = require("../db");
const { auth, resolveSalon, requireSalon } = require("../middleware/auth");
const { withSettlement } = require("../utils/settlement");
const r = express.Router();
r.use(auth, resolveSalon, requireSalon);

r.get("/overview", (req, res) => {
  const g = req.salonId;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 8) + "01";
  const one = (sql, ...p) => db.prepare(sql).get(...p);
  const clients = db.prepare("SELECT * FROM clients WHERE salon_id = ?").all(g).map(withSettlement);
  res.json({
    total_clients: clients.length,
    active_clients: clients.filter(m => m.status === "active" || m.status === "vip").length,
    vip_clients: clients.filter(m => m.status === "vip").length,
    total_revenue: one("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE salon_id=?", g).s,
    revenue_this_month: one("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE salon_id=? AND payment_date>=?", g, monthStart).s,
    new_clients_this_month: one("SELECT COUNT(*) c FROM clients WHERE salon_id=? AND join_date>=?", g, monthStart).c,
    appointments_today: one("SELECT COUNT(*) c FROM appointments WHERE salon_id=? AND appointment_date=? AND status='booked'", g, today).c,
    appointments_this_month: one("SELECT COUNT(*) c FROM appointments WHERE salon_id=? AND appointment_date>=? AND appointment_date<=?", g, monthStart, today).c,
    completed_this_month: one("SELECT COUNT(*) c FROM appointments WHERE salon_id=? AND appointment_date>=? AND status='completed'", g, monthStart).c,
    no_shows_this_month: one("SELECT COUNT(*) c FROM appointments WHERE salon_id=? AND appointment_date>=? AND status='no-show'", g, monthStart).c,
    upcoming_appointments: one("SELECT COUNT(*) c FROM appointments WHERE salon_id=? AND appointment_date>=? AND status='booked'", g, today).c,
    renewals_due_7_days: clients.filter(m => (m.status === "active" || m.status === "vip") && m.next_due_date >= today && m.next_due_date <= new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)).length,
    overdue_count: clients.filter(m => m.is_overdue).length,
    outstanding_balance: Math.round(clients.reduce((s, m) => s + m.balance_due, 0) * 100) / 100,
    settled_count: clients.filter(m => m.settlement_status === "settled").length,
    partial_count: clients.filter(m => m.settlement_status === "partial").length,
    low_stock_products: one("SELECT COUNT(*) c FROM products WHERE salon_id=? AND stock_qty <= low_stock_threshold AND is_active=1", g).c,
  });
});
r.get("/revenue-by-month", (req, res) => {
  res.json({ data: db.prepare(`SELECT strftime('%Y-%m', payment_date) AS month, SUM(amount) AS revenue, COUNT(*) AS payments
    FROM payments WHERE salon_id = ? GROUP BY month ORDER BY month`).all(req.salonId) });
});
r.get("/clients-by-month", (req, res) => {
  res.json({ data: db.prepare(`SELECT strftime('%Y-%m', join_date) AS month, COUNT(*) AS clients
    FROM clients WHERE salon_id = ? GROUP BY month ORDER BY month`).all(req.salonId) });
});
r.get("/appointments-by-day", (req, res) => {
  const days = Math.min(60, Math.max(7, parseInt(req.query.days, 10) || 14));
  const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  res.json({ data: db.prepare(`SELECT appointment_date AS day, COUNT(*) AS appointments,
    SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed,
    SUM(CASE WHEN status='no-show' THEN 1 ELSE 0 END) AS no_shows
    FROM appointments WHERE salon_id = ? AND appointment_date >= ? GROUP BY day ORDER BY day`).all(req.salonId, from) });
});
r.get("/package-distribution", (req, res) => {
  res.json({ data: db.prepare(`SELECT COALESCE(p.name,'No package') AS package, COUNT(*) AS clients
    FROM clients c LEFT JOIN packages p ON p.id = c.package_id
    WHERE c.salon_id = ? GROUP BY package ORDER BY clients DESC`).all(req.salonId) });
});
r.get("/service-popularity", (req, res) => {
  res.json({ data: db.prepare(`SELECT s.name AS service, COUNT(*) AS appointments, COALESCE(SUM(a.price),0) AS revenue
    FROM appointments a JOIN services s ON s.id = a.service_id
    WHERE a.salon_id = ? GROUP BY service ORDER BY appointments DESC`).all(req.salonId) });
});
r.get("/renewals-due", (req, res) => {
  const days = Math.min(90, Math.max(1, parseInt(req.query.days, 10) || 7));
  const today = new Date().toISOString().slice(0, 10);
  const until = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  const rows = db.prepare("SELECT * FROM clients WHERE salon_id=? AND status IN ('active','vip') AND next_due_date BETWEEN ? AND ? ORDER BY next_due_date")
    .all(req.salonId, today, until);
  res.json({ data: rows.map(withSettlement) });
});
r.get("/overdue", (req, res) => {
  const rows = db.prepare("SELECT * FROM clients WHERE salon_id=? AND status != 'cancelled'").all(req.salonId).map(withSettlement);
  res.json({ data: rows.filter(m => m.is_overdue) });
});
// Finance summary: revenue by method + recent payments.
r.get("/finance", (req, res) => {
  const g = req.salonId; const today = new Date().toISOString().slice(0, 10);
  res.json({
    revenue_today: db.prepare("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE salon_id=? AND payment_date=?").get(g, today).s,
    revenue_this_month: db.prepare("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE salon_id=? AND payment_date>=?").get(g, today.slice(0, 8) + "01").s,
    revenue_total: db.prepare("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE salon_id=?").get(g).s,
    by_method: db.prepare("SELECT method, SUM(amount) AS total, COUNT(*) AS count FROM payments WHERE salon_id=? GROUP BY method").all(g),
    recent_payments: db.prepare(`SELECT p.*, c.full_name AS client_name FROM payments p JOIN clients c ON c.id=p.client_id
      WHERE p.salon_id=? ORDER BY p.id DESC LIMIT 10`).all(g),
  });
});
module.exports = r;

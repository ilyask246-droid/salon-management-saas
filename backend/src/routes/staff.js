const express = require("express");
const db = require("../db");
const { auth, requireRole, resolveSalon, requireSalon } = require("../middleware/auth");
const r = express.Router();
r.use(auth, resolveSalon, requireSalon);
r.get("/", (req, res) => {
  const cond = ["salon_id = ?"], params = [req.salonId];
  if (req.query.is_active !== undefined) { cond.push("is_active = ?"); params.push(Number(req.query.is_active)); }
  if (req.query.role) { cond.push("role = ?"); params.push(req.query.role); }
  res.json({ data: db.prepare(`SELECT * FROM staff WHERE ${cond.join(" AND ")} ORDER BY name`).all(...params) });
});
r.post("/", requireRole("super_admin", "salon_admin"), (req, res) => {
  const { name, role, specialty, phone, email, commission_pct } = req.body || {};
  if (!name) return res.status(400).json({ error: "name required" });
  const s = db.prepare("INSERT INTO staff (salon_id, name, role, specialty, phone, email, commission_pct) VALUES (?,?,?,?,?,?,?)")
    .run(req.salonId, name, role || "Stylist", specialty || null, phone || null, email || null, Number(commission_pct) || 0);
  res.status(201).json(db.prepare("SELECT * FROM staff WHERE id = ?").get(s.lastInsertRowid));
});
r.put("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  const cur = db.prepare("SELECT * FROM staff WHERE id = ? AND salon_id = ?").get(req.params.id, req.salonId);
  if (!cur) return res.status(404).json({ error: "Staff member not found" });
  db.prepare("UPDATE staff SET name=?, role=?, specialty=?, phone=?, email=?, commission_pct=?, is_active=? WHERE id=?")
    .run(req.body.name ?? cur.name, req.body.role ?? cur.role, req.body.specialty ?? cur.specialty,
      req.body.phone ?? cur.phone, req.body.email ?? cur.email, Number(req.body.commission_pct ?? cur.commission_pct),
      req.body.is_active !== undefined ? Number(req.body.is_active) : cur.is_active, cur.id);
  res.json(db.prepare("SELECT * FROM staff WHERE id = ?").get(cur.id));
});
r.delete("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  db.prepare("DELETE FROM staff WHERE id = ? AND salon_id = ?").run(req.params.id, req.salonId);
  res.json({ ok: true });
});
module.exports = r;

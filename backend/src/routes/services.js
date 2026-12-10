const express = require("express");
const db = require("../db");
const { auth, requireRole, resolveSalon, requireSalon } = require("../middleware/auth");
const r = express.Router();
r.use(auth, resolveSalon, requireSalon);
r.get("/", (req, res) => {
  const cond = ["salon_id = ?"], params = [req.salonId];
  if (req.query.category) { cond.push("category = ?"); params.push(req.query.category); }
  if (req.query.is_active !== undefined) { cond.push("is_active = ?"); params.push(Number(req.query.is_active)); }
  res.json({ data: db.prepare(`SELECT * FROM services WHERE ${cond.join(" AND ")} ORDER BY category, name`).all(...params) });
});
r.post("/", requireRole("super_admin", "salon_admin"), (req, res) => {
  const { name, category, price, duration_minutes, description } = req.body || {};
  if (!name) return res.status(400).json({ error: "name required" });
  const s = db.prepare("INSERT INTO services (salon_id, name, category, price, duration_minutes, description) VALUES (?,?,?,?,?,?)")
    .run(req.salonId, name, category || null, Number(price) || 0, Number(duration_minutes) || 60, description || null);
  res.status(201).json(db.prepare("SELECT * FROM services WHERE id = ?").get(s.lastInsertRowid));
});
r.put("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  const cur = db.prepare("SELECT * FROM services WHERE id = ? AND salon_id = ?").get(req.params.id, req.salonId);
  if (!cur) return res.status(404).json({ error: "Service not found" });
  db.prepare("UPDATE services SET name=?, category=?, price=?, duration_minutes=?, description=?, is_active=? WHERE id=?")
    .run(req.body.name ?? cur.name, req.body.category ?? cur.category, Number(req.body.price ?? cur.price),
      Number(req.body.duration_minutes ?? cur.duration_minutes), req.body.description ?? cur.description,
      req.body.is_active !== undefined ? Number(req.body.is_active) : cur.is_active, cur.id);
  res.json(db.prepare("SELECT * FROM services WHERE id = ?").get(cur.id));
});
r.delete("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  db.prepare("DELETE FROM services WHERE id = ? AND salon_id = ?").run(req.params.id, req.salonId);
  res.json({ ok: true });
});
module.exports = r;

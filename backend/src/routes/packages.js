const express = require("express");
const db = require("../db");
const { auth, requireRole, resolveSalon, requireSalon } = require("../middleware/auth");
const r = express.Router();
r.use(auth, resolveSalon, requireSalon);
r.get("/", (req, res) => res.json({ data: db.prepare("SELECT * FROM packages WHERE salon_id = ? ORDER BY price").all(req.salonId) }));
r.post("/", requireRole("super_admin", "salon_admin"), (req, res) => {
  const { name, duration_days, price, description } = req.body || {};
  if (!name) return res.status(400).json({ error: "name required" });
  const p = db.prepare("INSERT INTO packages (salon_id, name, duration_days, price, description) VALUES (?,?,?,?,?)")
    .run(req.salonId, name, Number(duration_days) || 30, Number(price) || 0, description || null);
  res.status(201).json(db.prepare("SELECT * FROM packages WHERE id = ?").get(p.lastInsertRowid));
});
r.put("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  const cur = db.prepare("SELECT * FROM packages WHERE id = ? AND salon_id = ?").get(req.params.id, req.salonId);
  if (!cur) return res.status(404).json({ error: "Package not found" });
  db.prepare("UPDATE packages SET name=?, duration_days=?, price=?, description=? WHERE id=?")
    .run(req.body.name ?? cur.name, Number(req.body.duration_days ?? cur.duration_days), Number(req.body.price ?? cur.price), req.body.description ?? cur.description, cur.id);
  res.json(db.prepare("SELECT * FROM packages WHERE id = ?").get(cur.id));
});
r.delete("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  db.prepare("DELETE FROM packages WHERE id = ? AND salon_id = ?").run(req.params.id, req.salonId);
  res.json({ ok: true });
});
module.exports = r;

const express = require("express");
const db = require("../db");
const { auth, requireRole, resolveSalon } = require("../middleware/auth");
const { parsePagination, pageMeta } = require("../utils/pagination");
const r = express.Router();
r.use(auth, resolveSalon);

r.get("/", (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  let where = "", params = [];
  if (req.user.role !== "super_admin") { where = "WHERE s.id = ?"; params = [req.user.salon_id]; }
  const total = db.prepare(`SELECT COUNT(*) c FROM salons s ${where}`).get(...params).c;
  const rows = db.prepare(`SELECT s.*,
    (SELECT COUNT(*) FROM clients c WHERE c.salon_id = s.id) AS total_clients,
    (SELECT COUNT(*) FROM clients c WHERE c.salon_id = s.id AND c.status IN ('active','vip')) AS active_clients,
    (SELECT COUNT(*) FROM appointments a WHERE a.salon_id = s.id) AS total_appointments,
    (SELECT COALESCE(SUM(amount),0) FROM payments p WHERE p.salon_id = s.id) AS total_revenue
    FROM salons s ${where} ORDER BY s.id LIMIT ? OFFSET ?`).all(...params, limit, offset);
  res.json({ data: rows, meta: pageMeta(total, page, limit) });
});
r.post("/", requireRole("super_admin"), (req, res) => {
  const { name, owner_name, email, phone, address, city, plan_tier } = req.body || {};
  if (!name) return res.status(400).json({ error: "name required" });
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString(36);
  const g = db.prepare("INSERT INTO salons (name, slug, owner_name, email, phone, address, city, plan_tier) VALUES (?,?,?,?,?,?,?,?)")
    .run(name, slug, owner_name || null, email || null, phone || null, address || null, city || null, plan_tier || "starter");
  res.status(201).json(db.prepare("SELECT * FROM salons WHERE id = ?").get(g.lastInsertRowid));
});
r.get("/:id", (req, res) => {
  const id = Number(req.params.id);
  if (req.user.role !== "super_admin" && id !== req.user.salon_id)
    return res.status(403).json({ error: "Cross-tenant access denied" });
  const salon = db.prepare("SELECT * FROM salons WHERE id = ?").get(id);
  if (!salon) return res.status(404).json({ error: "Salon not found" });
  res.json(salon);
});
r.put("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  const id = Number(req.params.id);
  if (req.user.role !== "super_admin" && id !== req.user.salon_id)
    return res.status(403).json({ error: "Cross-tenant access denied" });
  const cur = db.prepare("SELECT * FROM salons WHERE id = ?").get(id);
  if (!cur) return res.status(404).json({ error: "Salon not found" });
  const f = ["name","owner_name","email","phone","address","city","status","plan_tier"];
  const next = { ...cur }; f.forEach(k => { if (req.body[k] !== undefined) next[k] = req.body[k]; });
  db.prepare("UPDATE salons SET name=?,owner_name=?,email=?,phone=?,address=?,city=?,status=?,plan_tier=? WHERE id=?")
    .run(next.name, next.owner_name, next.email, next.phone, next.address, next.city, next.status, next.plan_tier, id);
  res.json(db.prepare("SELECT * FROM salons WHERE id = ?").get(id));
});
module.exports = r;

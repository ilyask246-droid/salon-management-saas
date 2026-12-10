const express = require("express");
const db = require("../db");
const { auth, requireRole, resolveSalon, requireSalon } = require("../middleware/auth");
const { parsePagination, pageMeta } = require("../utils/pagination");
const r = express.Router();
r.use(auth, resolveSalon, requireSalon);
r.get("/", (req, res) => {
  const { page, limit, offset } = parsePagination(req);
  const cond = ["salon_id = ?"], params = [req.salonId];
  if (req.query.search) {
    cond.push("(name LIKE ? OR brand LIKE ? OR category LIKE ?)");
    const s = "%" + req.query.search + "%"; params.push(s, s, s);
  }
  if (req.query.low_stock === "1") cond.push("stock_qty <= low_stock_threshold");
  if (req.query.is_active !== undefined) { cond.push("is_active = ?"); params.push(Number(req.query.is_active)); }
  const where = "WHERE " + cond.join(" AND ");
  const total = db.prepare(`SELECT COUNT(*) c FROM products ${where}`).get(...params).c;
  const rows = db.prepare(`SELECT * FROM products ${where} ORDER BY name LIMIT ? OFFSET ?`).all(...params, limit, offset);
  res.json({ data: rows, meta: pageMeta(total, page, limit) });
});
r.post("/", requireRole("super_admin", "salon_admin", "staff"), (req, res) => {
  const { name, brand, category, price, cost, stock_qty, low_stock_threshold } = req.body || {};
  if (!name) return res.status(400).json({ error: "name required" });
  const p = db.prepare("INSERT INTO products (salon_id, name, brand, category, price, cost, stock_qty, low_stock_threshold) VALUES (?,?,?,?,?,?,?,?)")
    .run(req.salonId, name, brand || null, category || null, Number(price) || 0, Number(cost) || 0,
      Number(stock_qty) || 0, Number(low_stock_threshold) || 5);
  res.status(201).json(db.prepare("SELECT * FROM products WHERE id = ?").get(p.lastInsertRowid));
});
r.put("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  const cur = db.prepare("SELECT * FROM products WHERE id = ? AND salon_id = ?").get(req.params.id, req.salonId);
  if (!cur) return res.status(404).json({ error: "Product not found" });
  db.prepare("UPDATE products SET name=?, brand=?, category=?, price=?, cost=?, stock_qty=?, low_stock_threshold=?, is_active=? WHERE id=?")
    .run(req.body.name ?? cur.name, req.body.brand ?? cur.brand, req.body.category ?? cur.category,
      Number(req.body.price ?? cur.price), Number(req.body.cost ?? cur.cost),
      Number(req.body.stock_qty ?? cur.stock_qty), Number(req.body.low_stock_threshold ?? cur.low_stock_threshold),
      req.body.is_active !== undefined ? Number(req.body.is_active) : cur.is_active, cur.id);
  res.json(db.prepare("SELECT * FROM products WHERE id = ?").get(cur.id));
});
r.delete("/:id", requireRole("super_admin", "salon_admin"), (req, res) => {
  db.prepare("DELETE FROM products WHERE id = ? AND salon_id = ?").run(req.params.id, req.salonId);
  res.json({ ok: true });
});
module.exports = r;

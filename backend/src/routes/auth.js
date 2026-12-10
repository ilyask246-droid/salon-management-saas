const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../db");
const { auth } = require("../middleware/auth");
const r = express.Router();

r.post("/login", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "email and password required" });
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(String(email).toLowerCase().trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash))
    return res.status(401).json({ error: "Invalid credentials" });
  const token = jwt.sign({ sub: user.id, role: user.role },
    process.env.JWT_SECRET || "dev-secret", { expiresIn: process.env.JWT_EXPIRES || "7d" });
  res.json({ token, user: { id: user.id, salon_id: user.salon_id, name: user.name, email: user.email, role: user.role } });
});
r.get("/me", auth, (req, res) => res.json({ user: req.user }));
// SaaS onboarding: create a new salon tenant + its salon_admin + default
// packages and starter services, so a new salon can take bookings in minutes.
const DEFAULT_PACKAGES = [
  ["Monthly Glow Membership", 30, 5000, "Unlimited basic facials + 2 haircuts a month"],
  ["Quarterly Glow", 90, 12000, "Facials, hair spa and manicure/pedicure every month"],
  ["Annual Glow", 365, 40000, "Full-year premium care: facials, hair, bridal prep"],
];
const DEFAULT_SERVICES = [
  ["Haircut", "Hair", 1500, 45],
  ["Hair Color", "Hair", 6000, 120],
  ["Facial", "Skin", 3500, 60],
  ["Manicure", "Nails", 1200, 45],
  ["Pedicure", "Nails", 1500, 60],
  ["Bridal Makeup", "Makeup", 25000, 180],
];
r.post("/register-salon", (req, res) => {
  const { salon_name, owner_name, email, password, phone, city, address } = req.body || {};
  if (!salon_name || !email || !password) return res.status(400).json({ error: "salon_name, email, password required" });
  const slug = salon_name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString(36);
  try {
    const tx = db.transaction(() => {
      const g = db.prepare("INSERT INTO salons (name, slug, owner_name, email, phone, city, address) VALUES (?,?,?,?,?,?,?)")
        .run(salon_name, slug, owner_name || null, email, phone || null, city || null, address || null);
      const u = db.prepare("INSERT INTO users (salon_id, name, email, password_hash, role) VALUES (?,?,?,?,'salon_admin')")
        .run(g.lastInsertRowid, owner_name || salon_name + " Admin", String(email).toLowerCase(), bcrypt.hashSync(password, 10));
      const insPkg = db.prepare("INSERT INTO packages (salon_id, name, duration_days, price, description) VALUES (?,?,?,?,?)");
      DEFAULT_PACKAGES.forEach(([n, dur, price, desc]) => insPkg.run(g.lastInsertRowid, n, dur, price, desc));
      const insSvc = db.prepare("INSERT INTO services (salon_id, name, category, price, duration_minutes) VALUES (?,?,?,?,?)");
      DEFAULT_SERVICES.forEach(([n, cat, price, dur]) => insSvc.run(g.lastInsertRowid, n, cat, price, dur));
      return { salon_id: g.lastInsertRowid, user_id: u.lastInsertRowid };
    });
    res.status(201).json({ ok: true, ...tx() });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
module.exports = r;

const jwt = require("jsonwebtoken");
const db = require("../db");
function auth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing token" });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || "dev-secret");
    const user = db.prepare("SELECT id, salon_id, name, email, role, is_active FROM users WHERE id = ?").get(payload.sub);
    if (!user || !user.is_active) return res.status(401).json({ error: "Invalid user" });
    req.user = user; next();
  } catch { return res.status(401).json({ error: "Invalid or expired token" }); }
}
function requireRole(...roles) {
  return (req, res, next) =>
    roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Insufficient role" });
}
// Tenant isolation: salon_admin/staff are pinned to their own salon_id.
// super_admin selects a salon via ?salon_id=, X-Salon-Id header, or body.salon_id.
// A non-super user asking for another salon gets 403 — never cross-tenant data.
function resolveSalon(req, res, next) {
  const requested = req.query.salon_id || req.headers["x-salon-id"] || (req.body && req.body.salon_id);
  if (req.user.role === "super_admin") {
    req.salonId = requested ? Number(requested) : null; // null = all salons (list views)
  } else {
    if (requested && Number(requested) !== req.user.salon_id)
      return res.status(403).json({ error: "Cross-tenant access denied" });
    req.salonId = req.user.salon_id;
  }
  next();
}
function requireSalon(req, res, next) {
  if (!req.salonId) return res.status(400).json({ error: "salon_id is required (select a salon)" });
  next();
}
module.exports = { auth, requireRole, resolveSalon, requireSalon };

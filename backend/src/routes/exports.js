const express = require("express");
const ExcelJS = require("exceljs");
const db = require("../db");
const { auth, resolveSalon, requireSalon } = require("../middleware/auth");
const { withSettlement } = require("../utils/settlement");
const r = express.Router();
r.use(auth, resolveSalon, requireSalon);

// Date-range export: ONLY records inside [from, to] are downloaded.
// format=csv -> .csv ; format=xls|xlsx -> real Excel workbook (exceljs).
function validateRange(req, res) {
  const { from, to } = req.query;
  if (!from || !to) { res.status(400).json({ error: "from and to query params required (YYYY-MM-DD)" }); return null; }
  if (from > to) { res.status(400).json({ error: "from must be <= to" }); return null; }
  return { from, to };
}
function csvEscape(v) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
async function sendExport(res, rows, columns, format, filenameBase) {
  const fmt = String(format || "csv").toLowerCase();
  if (fmt === "csv") {
    const lines = [columns.join(",")];
    rows.forEach(row => lines.push(columns.map(c => csvEscape(row[c])).join(",")));
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="${filenameBase}.csv"`);
    return res.send(lines.join("\n"));
  }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Export");
  ws.columns = columns.map(c => ({ header: c, key: c, width: 18 }));
  ws.getRow(1).font = { bold: true };
  rows.forEach(row => ws.addRow(row));
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filenameBase}.xlsx"`);
  await wb.xlsx.write(res); res.end();
}
r.get("/clients", async (req, res) => {
  const range = validateRange(req, res); if (!range) return;
  const rows = db.prepare(`SELECT c.*, p.name AS package_name FROM clients c
    LEFT JOIN packages p ON p.id = c.package_id
    WHERE c.salon_id = ? AND c.join_date BETWEEN ? AND ? ORDER BY c.join_date`)
    .all(req.salonId, range.from, range.to).map(withSettlement);
  const cols = ["id","full_name","email","phone","gender","package_name","join_date","fee_amount","fee_paid_date","next_due_date","status","settlement_status","balance_due","emergency_contact_name","emergency_contact_phone"];
  await sendExport(res, rows, cols, req.query.format, `clients_${range.from}_to_${range.to}`);
});
r.get("/payments", async (req, res) => {
  const range = validateRange(req, res); if (!range) return;
  const rows = db.prepare(`SELECT p.*, c.full_name AS client_name FROM payments p
    JOIN clients c ON c.id = p.client_id
    WHERE p.salon_id = ? AND p.payment_date BETWEEN ? AND ? ORDER BY p.payment_date`)
    .all(req.salonId, range.from, range.to);
  const cols = ["id","invoice_no","client_name","amount","payment_date","method","period_from","period_to","balance_after","settlement_status"];
  await sendExport(res, rows, cols, req.query.format, `payments_${range.from}_to_${range.to}`);
});
r.get("/appointments", async (req, res) => {
  const range = validateRange(req, res); if (!range) return;
  const rows = db.prepare(`SELECT a.*, c.full_name AS client_name, s.name AS service_name, st.name AS staff_name
    FROM appointments a JOIN clients c ON c.id = a.client_id
    JOIN services s ON s.id = a.service_id LEFT JOIN staff st ON st.id = a.staff_id
    WHERE a.salon_id = ? AND a.appointment_date BETWEEN ? AND ? ORDER BY a.appointment_date, a.start_time`)
    .all(req.salonId, range.from, range.to);
  const cols = ["id","client_name","service_name","staff_name","appointment_date","start_time","duration_minutes","price","status","notes"];
  await sendExport(res, rows, cols, req.query.format, `appointments_${range.from}_to_${range.to}`);
});
module.exports = r;

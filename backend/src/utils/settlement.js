// Payment settlement logic.
// A client owes `fee_amount` for the current package billing cycle
// [cycle_start_date, next_due_date]. Payments whose payment_date falls in
// the current cycle count toward it. balance = fee - paid_in_cycle.
// balance == 0 -> "settled"; balance > 0 -> "partial" (or "unpaid" if 0 paid);
// balance > 0 after next_due_date -> overdue.
// Walk-in clients with no package owe 0, so they are always "settled".
const db = require("../db");
function paidInCycle(client) {
  const row = db.prepare(
    `SELECT COALESCE(SUM(amount),0) AS s FROM payments
     WHERE client_id = ? AND payment_date >= ?`
  ).get(client.id, client.cycle_start_date);
  return row.s;
}
function computeSettlement(client) {
  const paid = paidInCycle(client);
  const fee = Number(client.fee_amount) || 0;
  const balance = Math.max(0, Math.round((fee - paid) * 100) / 100);
  const today = new Date().toISOString().slice(0, 10);
  const isOverdue = balance > 0 && client.next_due_date < today && client.status !== "cancelled";
  const status = balance === 0 ? "settled" : paid === 0 ? "unpaid" : "partial";
  return { total_paid_in_cycle: paid, balance_due: balance, settlement_status: status, is_overdue: isOverdue };
}
function withSettlement(client) {
  if (!client) return client;
  return { ...client, ...computeSettlement(client) };
}
module.exports = { computeSettlement, withSettlement, paidInCycle };

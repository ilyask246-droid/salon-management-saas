// Smoke test: boots the API on a test port and checks core flows. Run: npm test
const { spawn } = require("child_process");
const PORT = 4201, BASE = `http://localhost:${PORT}/api`;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function main() {
  const srv = spawn("node", ["src/server.js"], { env: { ...process.env, PORT, JWT_SECRET: "test-secret" }, stdio: "ignore" });
  let fails = 0; const check = (name, ok) => { console.log((ok ? "PASS" : "FAIL") + " " + name); if (!ok) fails++; };
  try {
    // Wait for the server to be ready (poll /health, up to ~15s) instead of a fixed sleep.
    let up = false;
    for (let i = 0; i < 30 && !up; i++) {
      try { const r = await fetch(`http://localhost:${PORT}/health`); up = r.ok; } catch {}
      if (!up) await wait(500);
    }
    if (!up) throw new Error("server did not start on port " + PORT);
    const login = await (await fetch(BASE + "/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "admin@glowstudio.com", password: "admin123" }) })).json();
    check("login", !!login.token);
    const H = { Authorization: "Bearer " + login.token, "Content-Type": "application/json" };
    const c10 = await (await fetch(BASE + "/clients?page=1&limit=10", { headers: H })).json();
    check("pagination limit=10", c10.data.length === 10 && c10.meta.total >= 24);
    const c100 = await (await fetch(BASE + "/clients?page=1&limit=100", { headers: H })).json();
    check("pagination limit=100", c100.data.length >= 24 && c100.meta.limit === 100);
    const cOver = await (await fetch(BASE + "/clients?page=1&limit=500", { headers: H })).json();
    check("pagination clamp to 100", cOver.meta.limit === 100);
    const created = await (await fetch(BASE + "/clients", { method: "POST", headers: H, body: JSON.stringify({ full_name: "Smoke Test Client", phone: "0300-111", fee_amount: 3000, join_date: "2026-12-01" }) })).json();
    check("create client", !!created.id);
    const edited = await (await fetch(BASE + "/clients/" + created.id, { method: "PUT", headers: H, body: JSON.stringify({ phone: "0300-222", fee_amount: 3500 }) })).json();
    check("edit client diff", edited.changes && edited.changes.length === 2);
    const hist = await (await fetch(BASE + "/clients/" + created.id + "/history", { headers: H })).json();
    check("audit history old->new + who + when", hist.data.some(h => h.field_name === "phone" && h.old_value === "0300-111" && h.new_value === "0300-222" && h.changed_by_name && h.created_at));
    const p1 = await (await fetch(BASE + "/payments", { method: "POST", headers: H, body: JSON.stringify({ client_id: created.id, amount: 1500, method: "cash", payment_date: "2026-12-02" }) })).json();
    check("partial payment balance", p1.client.balance_due === 2000 && p1.client.settlement_status === "partial");
    const p2 = await (await fetch(BASE + "/payments", { method: "POST", headers: H, body: JSON.stringify({ client_id: created.id, amount: 2000, method: "bank", payment_date: "2026-12-03" }) })).json();
    check("settlement to zero", p2.client.balance_due === 0 && p2.client.settlement_status === "settled");
    // Appointment booking: pick first service + staff of this salon.
    const services = await (await fetch(BASE + "/services", { headers: H })).json();
    const staff = await (await fetch(BASE + "/staff", { headers: H })).json();
    check("services seeded", Array.isArray(services.data) && services.data.length >= 6);
    check("staff seeded", Array.isArray(staff.data) && staff.data.length >= 4);
    const appt = await (await fetch(BASE + "/appointments", { method: "POST", headers: H, body: JSON.stringify({ client_id: created.id, service_id: services.data[0].id, staff_id: staff.data[0].id, appointment_date: "2026-12-05", start_time: "10:00" }) })).json();
    check("create appointment", !!appt.id && appt.status === "booked");
    const clash = await fetch(BASE + "/appointments", { method: "POST", headers: H, body: JSON.stringify({ client_id: created.id, service_id: services.data[0].id, staff_id: staff.data[0].id, appointment_date: "2026-12-05", start_time: "10:00" }) });
    check("double-booking rejected 409", clash.status === 409);
    const done = await (await fetch(BASE + "/appointments/" + appt.id + "/status", { method: "POST", headers: H, body: JSON.stringify({ status: "completed" }) })).json();
    check("appointment status -> completed", done.status === "completed");
    const csv = await (await fetch(BASE + "/exports/clients?from=2026-12-01&to=2026-12-01&format=csv", { headers: H })).text();
    check("CSV export in-range only", csv.includes("Smoke Test Client") && csv.trim().split("\n").length >= 2);
    const csvOut = await (await fetch(BASE + "/exports/clients?from=2020-01-01&to=2020-01-31&format=csv", { headers: H })).text();
    check("CSV export excludes out-of-range", !csvOut.includes("Smoke Test Client"));
    const xlsx = await fetch(BASE + "/exports/payments?from=2026-12-01&to=2026-12-31&format=xlsx", { headers: H });
    check("XLSX payments export", xlsx.ok && (xlsx.headers.get("content-type") || "").includes("spreadsheet"));
    const xlsxAppt = await fetch(BASE + "/exports/appointments?from=2026-12-01&to=2026-12-31&format=xlsx", { headers: H });
    check("XLSX appointments export", xlsxAppt.ok && (xlsxAppt.headers.get("content-type") || "").includes("spreadsheet"));
    const an = await (await fetch(BASE + "/analytics/overview", { headers: H })).json();
    check("analytics overview", an.total_clients >= 24 && typeof an.revenue_this_month === "number" && typeof an.appointments_today === "number");
    // Tenant isolation: Glow Studio admin asking for salon 2 must get 403.
    const cross = await fetch(BASE + "/clients?salon_id=2", { headers: H });
    check("tenant isolation 403", cross.status === 403);
  } finally { srv.kill(); }
  console.log(fails === 0 ? "ALL SMOKE TESTS PASSED" : fails + " FAILURES");
  process.exit(fails ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });

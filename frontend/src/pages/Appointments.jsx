import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client.js";
import Pagination from "../components/Pagination.jsx";
export default function Appointments() {
  const [rows, setRows] = useState([]); const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1); const [limit, setLimit] = useState(10);
  const [date, setDate] = useState(""); const [status, setStatus] = useState("");
  const [staffFilter, setStaffFilter] = useState(""); const [search, setSearch] = useState("");
  const [clients, setClients] = useState([]); const [services, setServices] = useState([]); const [staff, setStaff] = useState([]);
  const [showForm, setShowForm] = useState(false); const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ client_id: "", service_id: "", staff_id: "", appointment_date: new Date().toISOString().slice(0, 10), start_time: "10:00", notes: "" });
  function load() {
    const q = new URLSearchParams({ page, limit });
    if (date) q.set("date", date); if (status) q.set("status", status);
    if (staffFilter) q.set("staff_id", staffFilter); if (search) q.set("search", search);
    api.get("/appointments?" + q).then(d => { setRows(d.data); setMeta(d.meta); }).catch(e => setMsg(e.message));
  }
  useEffect(load, [page, limit, status, staffFilter]);
  useEffect(() => {
    api.get("/clients?limit=100").then(d => setClients(d.data)).catch(() => {});
    api.get("/services?is_active=1").then(d => setServices(d.data)).catch(() => {});
    api.get("/staff?is_active=1").then(d => setStaff(d.data)).catch(() => {});
  }, []);
  async function book(e) {
    e.preventDefault();
    try {
      await api.post("/appointments", { ...form, client_id: Number(form.client_id), service_id: Number(form.service_id), staff_id: form.staff_id ? Number(form.staff_id) : undefined });
      setShowForm(false); setMsg("Appointment booked ✓"); setPage(1); load();
    } catch (ex) { setMsg(ex.message); }
  }
  async function markStatus(id, s) {
    try { await api.post("/appointments/" + id + "/status", { status: s }); setMsg("Appointment marked " + s + " ✓"); load(); }
    catch (ex) { setMsg(ex.message); }
  }
  return (
    <div>
      <div className="row-between"><h1>Appointments {meta && <span className="muted">({meta.total} total)</span>}</h1>
        <button className="primary" onClick={() => setShowForm(!showForm)}>+ Book Appointment</button></div>
      {msg && <div className="notice">{msg}</div>}
      {showForm && (
        <form className="card form-grid" onSubmit={book}>
          <label>Client*<select required value={form.client_id} onChange={e => setForm({ ...form, client_id: e.target.value })}>
            <option value="">Select client</option>{clients.map(c => <option key={c.id} value={c.id}>{c.full_name} — {c.phone}</option>)}</select></label>
          <label>Service*<select required value={form.service_id} onChange={e => setForm({ ...form, service_id: e.target.value })}>
            <option value="">Select service</option>{services.map(s => <option key={s.id} value={s.id}>{s.name} — Rs {s.price} · {s.duration_minutes} min</option>)}</select></label>
          <label>Stylist<select value={form.staff_id} onChange={e => setForm({ ...form, staff_id: e.target.value })}>
            <option value="">Any available</option>{staff.map(s => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}</select></label>
          <label>Date<input type="date" required value={form.appointment_date} onChange={e => setForm({ ...form, appointment_date: e.target.value })} /></label>
          <label>Start time<input type="time" required value={form.start_time} onChange={e => setForm({ ...form, start_time: e.target.value })} /></label>
          <label>Notes<input value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
          <button className="primary">Book Appointment</button>
        </form>
      )}
      <div className="filters">
        <label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
        <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All statuses</option><option>booked</option><option>completed</option><option>cancelled</option><option>no-show</option>
        </select>
        <select value={staffFilter} onChange={e => { setStaffFilter(e.target.value); setPage(1); }}>
          <option value="">All stylists</option>{staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input placeholder="Search client / service…" value={search} onChange={e => setSearch(e.target.value)} />
        <button onClick={() => { setPage(1); load(); }}>Search</button>
        <button onClick={() => { setDate(new Date().toISOString().slice(0, 10)); setPage(1); }}>Today</button>
      </div>
      <div className="card table-wrap"><table>
        <thead><tr><th>Date</th><th>Time</th><th>Client</th><th>Service</th><th>Stylist</th><th>Price</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{rows.map(a => (
          <tr key={a.id}><td>{a.appointment_date}</td><td>{a.start_time}</td>
          <td><Link to={"/clients/" + a.client_id}>{a.client_name}</Link></td><td>{a.service_name}</td>
          <td>{a.staff_name || "—"}</td><td>Rs {a.price}</td>
          <td><span className={"badge " + a.status}>{a.status}</span></td>
          <td>{a.status === "booked" && (<>
            <button onClick={() => markStatus(a.id, "completed")}>✓ Done</button>{" "}
            <button onClick={() => markStatus(a.id, "no-show")}>No-show</button>{" "}
            <button onClick={() => markStatus(a.id, "cancelled")}>Cancel</button>
          </>)}</td></tr>
        ))}</tbody></table></div>
      <Pagination meta={meta} onPage={setPage} onLimit={n => { setLimit(n); setPage(1); }} />
    </div>
  );
}

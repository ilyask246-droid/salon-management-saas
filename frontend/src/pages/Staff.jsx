import { useEffect, useState } from "react";
import { api } from "../api/client.js";
export default function Staff() {
  const [rows, setRows] = useState([]); const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ name: "", role: "Stylist", specialty: "", phone: "", email: "", commission_pct: 10 });
  const [edit, setEdit] = useState(null);
  function load() { api.get("/staff").then(d => setRows(d.data)).catch(e => setMsg(e.message)); }
  useEffect(load, []);
  async function submit(e) {
    e.preventDefault();
    try {
      if (edit) { await api.put("/staff/" + edit.id, { ...form, commission_pct: Number(form.commission_pct) }); setMsg("Staff updated ✓"); }
      else { await api.post("/staff", { ...form, commission_pct: Number(form.commission_pct) }); setMsg("Staff added ✓"); }
      setForm({ name: "", role: "Stylist", specialty: "", phone: "", email: "", commission_pct: 10 }); setEdit(null); load();
    } catch (ex) { setMsg(ex.message); }
  }
  async function remove(id) {
    if (!confirm("Remove this staff member?")) return;
    try { await api.del("/staff/" + id); setMsg("Staff removed ✓"); load(); } catch (ex) { setMsg(ex.message); }
  }
  return (
    <div><h1>Staff — Stylists & Therapists</h1>{msg && <div className="notice">{msg}</div>}
      <form className="card form-grid" onSubmit={submit}>
        <label>Name*<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
        <label>Role<select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
          <option>Stylist</option><option>Senior Stylist</option><option>Makeup Artist</option><option>Skin Therapist</option><option>Nail Technician</option><option>Receptionist</option></select></label>
        <label>Specialty<input value={form.specialty} onChange={e => setForm({ ...form, specialty: e.target.value })} placeholder="e.g. Haircuts & Coloring" /></label>
        <label>Phone<input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
        <label>Email<input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
        <label>Commission %<input type="number" value={form.commission_pct} onChange={e => setForm({ ...form, commission_pct: e.target.value })} /></label>
        <button className="primary">{edit ? "Save Changes" : "+ Add Staff"}</button>
        {edit && <button type="button" onClick={() => { setEdit(null); setForm({ name: "", role: "Stylist", specialty: "", phone: "", email: "", commission_pct: 10 }); }}>Cancel</button>}
      </form>
      <div className="card table-wrap"><table>
        <thead><tr><th>Name</th><th>Role</th><th>Specialty</th><th>Phone</th><th>Commission</th><th>Active</th><th></th></tr></thead>
        <tbody>{rows.map(s => <tr key={s.id}><td>{s.name}</td><td>{s.role}</td><td>{s.specialty || "—"}</td><td>{s.phone || "—"}</td>
          <td>{s.commission_pct}%</td><td>{s.is_active ? "Yes" : "No"}</td>
          <td><button onClick={() => { setEdit(s); setForm({ name: s.name, role: s.role, specialty: s.specialty || "", phone: s.phone || "", email: s.email || "", commission_pct: s.commission_pct }); }}>Edit</button>{" "}
          <button onClick={() => remove(s.id)}>Remove</button></td></tr>)}</tbody>
      </table></div>
    </div>
  );
}

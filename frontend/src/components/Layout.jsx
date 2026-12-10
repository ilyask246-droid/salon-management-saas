import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { api, setSalonId, getSalonId } from "../api/client.js";
export default function Layout() {
  const nav = useNavigate();
  const user = JSON.parse(localStorage.getItem("salon_user") || "{}");
  const [salons, setSalons] = useState([]);
  const [salonId, setLocalSalon] = useState(getSalonId() || "");
  useEffect(() => {
    api.get("/salons?limit=100").then(d => {
      setSalons(d.data);
      if (!getSalonId() && d.data.length) { setSalonId(d.data[0].id); setLocalSalon(String(d.data[0].id)); }
    }).catch(() => {});
  }, []);
  function switchSalon(id) { setSalonId(id); setLocalSalon(id); window.location.reload(); }
  function logout() { localStorage.clear(); nav("/login"); }
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="logo">💅 GlowDesk</div>
        {user.role === "super_admin" && (
          <select className="salon-switcher" value={salonId} onChange={e => switchSalon(e.target.value)}>
            {salons.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        )}
        <nav>
          <NavLink to="/">📊 Dashboard</NavLink>
          <NavLink to="/clients">👥 Clients</NavLink>
          <NavLink to="/appointments">📅 Appointments</NavLink>
          <NavLink to="/services">✂️ Services & Products</NavLink>
          <NavLink to="/staff">💇 Staff</NavLink>
          <NavLink to="/payments">💳 Payments</NavLink>
          <NavLink to="/finance">💰 Finance</NavLink>
          <NavLink to="/exports">⬇️ Exports</NavLink>
          {user.role === "super_admin" && <NavLink to="/salons">🏢 Salons (Clients)</NavLink>}
        </nav>
        <div className="side-user">
          <div>{user.name}</div><small>{user.role}</small>
          <button onClick={logout}>Logout</button>
        </div>
      </aside>
      <main className="content"><Outlet /></main>
    </div>
  );
}

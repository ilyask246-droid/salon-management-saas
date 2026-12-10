import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { api } from "../api/client.js";
export default function Finance() {
  const [f, setF] = useState(null); const [rev, setRev] = useState([]);
  const [packages, setPackages] = useState([]); const [pkg, setPkg] = useState({ name: "", duration_days: 30, price: "", description: "" });
  const [msg, setMsg] = useState("");
  function load() {
    api.get("/analytics/finance").then(setF).catch(() => {});
    api.get("/analytics/revenue-by-month").then(d => setRev(d.data)).catch(() => {});
    api.get("/packages").then(d => setPackages(d.data)).catch(() => {});
  }
  useEffect(load, []);
  async function addPkg(e) { e.preventDefault(); try { await api.post("/packages", { ...pkg, price: Number(pkg.price), duration_days: Number(pkg.duration_days) }); setMsg("Package added ✓"); load(); } catch (ex) { setMsg(ex.message); } }
  if (!f) return <p>Loading finance…</p>;
  return (
    <div><h1>Salon Finance</h1>{msg && <div className="notice">{msg}</div>}
      <div className="kpi-grid">
        <div className="card kpi"><div className="kpi-value">Rs {f.revenue_today.toLocaleString()}</div><div className="muted">Revenue Today</div></div>
        <div className="card kpi"><div className="kpi-value">Rs {f.revenue_this_month.toLocaleString()}</div><div className="muted">Revenue This Month</div></div>
        <div className="card kpi"><div className="kpi-value">Rs {f.revenue_total.toLocaleString()}</div><div className="muted">Total Revenue</div></div>
      </div>
      <div className="grid-2">
        <div className="card"><h3>Revenue by Month</h3><ResponsiveContainer width="100%" height={240}><BarChart data={rev}><XAxis dataKey="month" /><YAxis /><Tooltip /><Bar dataKey="revenue" fill="#00b894" /></BarChart></ResponsiveContainer></div>
        <div className="card"><h3>Revenue by Method</h3>
          {f.by_method.map(m => <div key={m.method} className="row-between"><span>{m.method} ({m.count} payments)</span><b>Rs {m.total.toLocaleString()}</b></div>)}
          <h3 style={{ marginTop: 16 }}>Recent Payments</h3>
          {f.recent_payments.map(p => <div key={p.id} className="row-between"><span>{p.client_name} · {p.payment_date}</span><span>Rs {p.amount}</span></div>)}
        </div>
        <div className="card"><h3>Packages / Memberships</h3>
          {packages.map(p => <div key={p.id} className="row-between"><span>{p.name} — {p.duration_days} days</span><b>Rs {p.price}</b></div>)}
          <form className="form-grid" onSubmit={addPkg} style={{ marginTop: 12 }}>
            <label>Package name<input required value={pkg.name} onChange={e => setPkg({ ...pkg, name: e.target.value })} /></label>
            <label>Duration (days)<input type="number" value={pkg.duration_days} onChange={e => setPkg({ ...pkg, duration_days: e.target.value })} /></label>
            <label>Price (Rs)<input type="number" required value={pkg.price} onChange={e => setPkg({ ...pkg, price: e.target.value })} /></label>
            <label>Description<input value={pkg.description} onChange={e => setPkg({ ...pkg, description: e.target.value })} /></label>
            <button className="primary">Add Package</button>
          </form>
        </div>
      </div>
    </div>
  );
}

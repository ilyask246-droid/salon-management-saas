import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from "recharts";
import { api } from "../api/client.js";
const COLORS = ["#e84393", "#00b894", "#fdcb6e", "#e17055", "#0984e3"];
export default function Dashboard() {
  const [o, setO] = useState(null); const [rev, setRev] = useState([]); const [joins, setJoins] = useState([]);
  const [pkgs, setPkgs] = useState([]); const [renewals, setRenewals] = useState([]); const [overdue, setOverdue] = useState([]);
  const [todayAppts, setTodayAppts] = useState([]);
  useEffect(() => {
    api.get("/analytics/overview").then(setO).catch(() => {});
    api.get("/analytics/revenue-by-month").then(d => setRev(d.data)).catch(() => {});
    api.get("/analytics/clients-by-month").then(d => setJoins(d.data)).catch(() => {});
    api.get("/analytics/package-distribution").then(d => setPkgs(d.data)).catch(() => {});
    api.get("/analytics/renewals-due?days=7").then(d => setRenewals(d.data)).catch(() => {});
    api.get("/analytics/overdue").then(d => setOverdue(d.data)).catch(() => {});
    api.get("/appointments/today").then(d => setTodayAppts(d.data)).catch(() => {});
  }, []);
  if (!o) return <p>Loading dashboard…</p>;
  const kpis = [
    ["Appointments Today", o.appointments_today],
    ["Revenue This Month", "Rs " + o.revenue_this_month.toLocaleString()],
    ["Total Revenue", "Rs " + o.total_revenue.toLocaleString()],
    ["Total Clients", o.total_clients],
    ["New Clients (Month)", o.new_clients_this_month],
    ["No-Shows (Month)", o.no_shows_this_month],
    ["Renewals Due in 7 Days", o.renewals_due_7_days],
    ["Overdue", o.overdue_count],
    ["Outstanding Balance", "Rs " + o.outstanding_balance.toLocaleString()],
  ];
  return (
    <div>
      <h1>Dashboard</h1>
      <div className="kpi-grid">{kpis.map(([l, v]) => <div className="card kpi" key={l}><div className="kpi-value">{v}</div><div className="muted">{l}</div></div>)}</div>
      <div className="grid-2">
        <div className="card"><h3>Revenue by Month</h3>
          <ResponsiveContainer width="100%" height={240}><BarChart data={rev}><XAxis dataKey="month" /><YAxis /><Tooltip /><Bar dataKey="revenue" fill="#e84393" /></BarChart></ResponsiveContainer></div>
        <div className="card"><h3>New Clients by Month</h3>
          <ResponsiveContainer width="100%" height={240}><LineChart data={joins}><XAxis dataKey="month" /><YAxis /><Tooltip /><Line dataKey="clients" stroke="#00b894" strokeWidth={2} /></LineChart></ResponsiveContainer></div>
        <div className="card"><h3>Package Distribution</h3>
          <ResponsiveContainer width="100%" height={240}><PieChart><Pie data={pkgs} dataKey="clients" nameKey="package" label>
            {pkgs.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div>
        <div className="card"><h3>Today's Appointments ({todayAppts.length})</h3>
          {todayAppts.slice(0, 6).map(a => <div key={a.id} className="row-between"><span><Link to={"/clients/" + a.client_id}>{a.client_name}</Link> · {a.service_name}</span><span>{a.start_time} · <span className={"badge " + a.status}>{a.status}</span></span></div>)}
          {todayAppts.length === 0 && <p className="muted">No appointments today.</p>}
          <h3 style={{ marginTop: 16 }}>Renewals Due in 7 Days ({renewals.length})</h3>
          {renewals.slice(0, 6).map(m => <div key={m.id} className="row-between"><Link to={"/clients/" + m.id}>{m.full_name}</Link><span>{m.next_due_date}</span></div>)}
          <h3 style={{ marginTop: 16 }}>Overdue Payments ({overdue.length})</h3>
          {overdue.slice(0, 6).map(m => <div key={m.id} className="row-between"><Link to={"/clients/" + m.id}>{m.full_name}</Link><span className="badge red">Rs {m.balance_due} due</span></div>)}
        </div>
      </div>
    </div>
  );
}

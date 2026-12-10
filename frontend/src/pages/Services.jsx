import { useEffect, useState } from "react";
import { api } from "../api/client.js";
export default function Services() {
  const [services, setServices] = useState([]); const [products, setProducts] = useState([]);
  const [msg, setMsg] = useState("");
  const [svc, setSvc] = useState({ name: "", category: "Hair", price: "", duration_minutes: 60, description: "" });
  const [prod, setProd] = useState({ name: "", brand: "", category: "Hair Care", price: "", cost: "", stock_qty: "" });
  function load() {
    api.get("/services").then(d => setServices(d.data)).catch(() => {});
    api.get("/products?limit=100").then(d => setProducts(d.data)).catch(() => {});
  }
  useEffect(load, []);
  async function addService(e) {
    e.preventDefault();
    try { await api.post("/services", { ...svc, price: Number(svc.price), duration_minutes: Number(svc.duration_minutes) }); setMsg("Service added ✓"); setSvc({ name: "", category: "Hair", price: "", duration_minutes: 60, description: "" }); load(); }
    catch (ex) { setMsg(ex.message); }
  }
  async function addProduct(e) {
    e.preventDefault();
    try { await api.post("/products", { ...prod, price: Number(prod.price), cost: Number(prod.cost) || 0, stock_qty: Number(prod.stock_qty) || 0 }); setMsg("Product added ✓"); setProd({ name: "", brand: "", category: "Hair Care", price: "", cost: "", stock_qty: "" }); load(); }
    catch (ex) { setMsg(ex.message); }
  }
  async function toggleService(s) {
    try { await api.put("/services/" + s.id, { is_active: s.is_active ? 0 : 1 }); load(); } catch (ex) { setMsg(ex.message); }
  }
  async function restock(p) {
    const qty = prompt("Add how many units of " + p.name + "?", "10");
    if (qty === null) return;
    try { await api.put("/products/" + p.id, { stock_qty: p.stock_qty + Number(qty) }); setMsg("Stock updated ✓"); load(); } catch (ex) { setMsg(ex.message); }
  }
  return (
    <div><h1>Services & Retail Products</h1>{msg && <div className="notice">{msg}</div>}
      <div className="card"><h3>Services</h3>
        <div className="table-wrap"><table>
          <thead><tr><th>Service</th><th>Category</th><th>Price</th><th>Duration</th><th>Active</th><th></th></tr></thead>
          <tbody>{services.map(s => <tr key={s.id}><td>{s.name}</td><td>{s.category}</td><td>Rs {s.price}</td><td>{s.duration_minutes} min</td>
            <td>{s.is_active ? "Yes" : "No"}</td><td><button onClick={() => toggleService(s)}>{s.is_active ? "Deactivate" : "Activate"}</button></td></tr>)}</tbody>
        </table></div>
        <form className="form-grid" onSubmit={addService} style={{ marginTop: 16 }}>
          <label>Service name*<input required value={svc.name} onChange={e => setSvc({ ...svc, name: e.target.value })} /></label>
          <label>Category<select value={svc.category} onChange={e => setSvc({ ...svc, category: e.target.value })}>
            <option>Hair</option><option>Skin</option><option>Nails</option><option>Makeup</option><option>Other</option></select></label>
          <label>Price (Rs)<input type="number" required value={svc.price} onChange={e => setSvc({ ...svc, price: e.target.value })} /></label>
          <label>Duration (min)<input type="number" value={svc.duration_minutes} onChange={e => setSvc({ ...svc, duration_minutes: e.target.value })} /></label>
          <label>Description<input value={svc.description} onChange={e => setSvc({ ...svc, description: e.target.value })} /></label>
          <button className="primary">Add Service</button>
        </form>
      </div>
      <div className="card"><h3>Retail Products (inventory)</h3>
        <div className="table-wrap"><table>
          <thead><tr><th>Product</th><th>Brand</th><th>Category</th><th>Price</th><th>Stock</th><th></th></tr></thead>
          <tbody>{products.map(p => <tr key={p.id}><td>{p.name}</td><td>{p.brand}</td><td>{p.category}</td><td>Rs {p.price}</td>
            <td>{p.stock_qty <= p.low_stock_threshold ? <span className="badge red">Low: {p.stock_qty}</span> : p.stock_qty}</td>
            <td><button onClick={() => restock(p)}>+ Restock</button></td></tr>)}</tbody>
        </table></div>
        <form className="form-grid" onSubmit={addProduct} style={{ marginTop: 16 }}>
          <label>Product name*<input required value={prod.name} onChange={e => setProd({ ...prod, name: e.target.value })} /></label>
          <label>Brand<input value={prod.brand} onChange={e => setProd({ ...prod, brand: e.target.value })} /></label>
          <label>Category<select value={prod.category} onChange={e => setProd({ ...prod, category: e.target.value })}>
            <option>Hair Care</option><option>Skin Care</option><option>Nails</option><option>Makeup</option><option>Other</option></select></label>
          <label>Price (Rs)<input type="number" required value={prod.price} onChange={e => setProd({ ...prod, price: e.target.value })} /></label>
          <label>Cost (Rs)<input type="number" value={prod.cost} onChange={e => setProd({ ...prod, cost: e.target.value })} /></label>
          <label>Stock qty<input type="number" value={prod.stock_qty} onChange={e => setProd({ ...prod, stock_qty: e.target.value })} /></label>
          <button className="primary">Add Product</button>
        </form>
      </div>
    </div>
  );
}

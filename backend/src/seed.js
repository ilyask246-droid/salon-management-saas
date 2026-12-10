// Seed: 3 salons x 24 clients + services, staff, appointments, products,
// payments (settled / partial / unpaid mix).
// Run: npm run seed   (safe to re-run: it clears existing data first)
const bcrypt = require("bcryptjs");
const db = require("./db");
db.exec("DELETE FROM audit_logs; DELETE FROM payments; DELETE FROM appointments; DELETE FROM products; DELETE FROM staff; DELETE FROM services; DELETE FROM clients; DELETE FROM packages; DELETE FROM users; DELETE FROM salons;");
const hash = p => bcrypt.hashSync(p, 10);
db.prepare("INSERT INTO users (salon_id,name,email,password_hash,role) VALUES (NULL,'SaaS Owner','owner@salondesk.com',?,'super_admin')").run(hash("owner123"));
const firstNames = ["Ayesha","Sara","Fatima","Hira","Zainab","Maryam","Noor","Khadija","Amna","Sana","Iqra","Mahnoor","Rabia","Areeba","Laiba","Anaya","Mehwish","Nimra","Sidra","Hafsa","Bushra","Sadia","Farah","Zara"];
const lastNames = ["Khan","Malik","Sheikh","Butt","Chaudhry"];
const salonDefs = [
  { name: "Glow Studio", city: "Lahore", admin: "admin@glowstudio.com" },
  { name: "Luxe Salon & Spa", city: "Karachi", admin: "admin@luxesalon.com" },
  { name: "Blush Beauty Bar", city: "Islamabad", admin: "admin@blushbeauty.com" },
];
const SERVICE_DEFS = [
  ["Haircut", "Hair", 1500, 45],
  ["Hair Color", "Hair", 6000, 120],
  ["Keratin Treatment", "Hair", 12000, 180],
  ["Facial", "Skin", 3500, 60],
  ["HydraFacial", "Skin", 8000, 75],
  ["Manicure", "Nails", 1200, 45],
  ["Pedicure", "Nails", 1500, 60],
  ["Bridal Makeup", "Makeup", 25000, 180],
];
const STAFF_DEFS = [
  ["Ayesha Rahman", "Senior Stylist", "Haircuts & Coloring"],
  ["Sana Iqbal", "Makeup Artist", "Bridal & Party Makeup"],
  ["Hira Nawaz", "Skin Therapist", "Facials & HydraFacial"],
  ["Mahnoor Tariq", "Nail Technician", "Manicure & Pedicure"],
];
const PRODUCT_DEFS = [
  ["Argan Repair Shampoo", "L'Oréal", "Hair Care", 2500, 1400, 18],
  ["Keratin Smooth Serum", "Tresemmé", "Hair Care", 4200, 2400, 12],
  ["Vitamin C Face Wash", "Garnier", "Skin Care", 1800, 950, 25],
  ["Gel Nail Polish Set", "OPI", "Nails", 3500, 1900, 9],
  ["Coconut Hair Oil", "Dabur", "Hair Care", 1200, 600, 30],
  ["Clay Glow Face Mask", "The Body Shop", "Skin Care", 2200, 1100, 4],
];
function d(offsetDays) { const x = new Date(Date.now() + offsetDays * 864e5); return x.toISOString().slice(0, 10); }
salonDefs.forEach((sd, gi) => {
  const slug = sd.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const g = db.prepare("INSERT INTO salons (name,slug,owner_name,email,phone,city,address) VALUES (?,?,?,?,?,?,?)")
    .run(sd.name, slug, "Salon Owner " + (gi + 1), sd.admin, "0300-000000" + gi, sd.city, "Main Boulevard, " + sd.city);
  const salonId = g.lastInsertRowid;
  const admin = db.prepare("INSERT INTO users (salon_id,name,email,password_hash,role) VALUES (?,?,?,?,'salon_admin')")
    .run(salonId, sd.name + " Admin", sd.admin, hash("admin123"));
  db.prepare("INSERT INTO users (salon_id,name,email,password_hash,role) VALUES (?,?,?,?,'staff')")
    .run(salonId, "Front Desk", "staff" + (gi + 1) + "@salondesk.com", hash("staff123"));
  const packages = [];
  [["Monthly Glow Membership", 30, 5000, "Unlimited basic facials + 2 haircuts a month"],
   ["Quarterly Glow", 90, 12000, "Facials, hair spa and manicure/pedicure every month"],
   ["Annual Glow", 365, 40000, "Full-year premium care: facials, hair, bridal prep"]].forEach(([n, dur, price, desc]) => {
    packages.push(db.prepare("INSERT INTO packages (salon_id,name,duration_days,price,description) VALUES (?,?,?,?,?)").run(salonId, n, dur, price, desc).lastInsertRowid);
  });
  const services = SERVICE_DEFS.map(([n, cat, price, dur]) =>
    db.prepare("INSERT INTO services (salon_id,name,category,price,duration_minutes) VALUES (?,?,?,?,?)").run(salonId, n, cat, price, dur).lastInsertRowid);
  const staffIds = STAFF_DEFS.map(([n, role, spec], si) =>
    db.prepare("INSERT INTO staff (salon_id,name,role,specialty,phone,commission_pct) VALUES (?,?,?,?,?,?)")
      .run(salonId, n, role, spec, "0321-55501" + (gi * 10 + si), 10).lastInsertRowid);
  PRODUCT_DEFS.forEach(([n, brand, cat, price, cost, stock]) => {
    db.prepare("INSERT INTO products (salon_id,name,brand,category,price,cost,stock_qty,low_stock_threshold) VALUES (?,?,?,?,?,?,?,?)")
      .run(salonId, n, brand, cat, price, cost, stock, 5);
  });
  const clientIds = [];
  for (let i = 0; i < 24; i++) {
    const pkgIdx = i % 3;
    const pkg = db.prepare("SELECT * FROM packages WHERE id=?").get(packages[pkgIdx]);
    const joinOffset = -((i * 13) % 150) - 5;               // spread joins over ~5 months
    const join = d(joinOffset);
    const cycleStart = d(-(i % 25));                          // current cycle started recently
    const nextDue = d(pkg.duration_days - (i % 25) - (i % 5 === 0 ? pkg.duration_days : 0)); // some overdue
    const status = i % 9 === 0 ? "vip" : i % 11 === 0 ? "inactive" : "active";
    const m = db.prepare(`INSERT INTO clients (salon_id,package_id,full_name,email,phone,gender,address,
      emergency_contact_name,emergency_contact_phone,join_date,cycle_start_date,fee_amount,fee_paid_date,next_due_date,status)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(salonId, pkg.id,
      firstNames[i] + " " + lastNames[i % 5],
      firstNames[i].toLowerCase() + (gi * 100 + i) + "@example.com", "03" + (10 + i) + "-12345" + (10 + i),
      "female", "Street " + (i + 1) + ", " + sd.city,
      "Emergency " + firstNames[i], "0300-99999" + (10 + i), join, cycleStart, pkg.price,
      cycleStart, nextDue, status);
    const clientId = m.lastInsertRowid;
    clientIds.push(clientId);
    db.prepare(`INSERT INTO audit_logs (salon_id,client_id,entity_type,entity_id,action,changed_by_user_id,changed_by_name,changed_by_role)
      VALUES (?,?,'client',?,'create',?,?, 'salon_admin')`).run(salonId, clientId, clientId, admin.lastInsertRowid, sd.name + " Admin");
    // Payments: pattern cycles settled / partial / unpaid
    const mode = i % 3;
    const pay = (amount, date, method) => {
      const ins = db.prepare(`INSERT INTO payments (salon_id,client_id,package_id,invoice_no,amount,payment_date,method,period_from,period_to,recorded_by)
        VALUES (?,?,?,?,?,?,?,?,?,?)`).run(salonId, clientId, pkg.id, "INV-" + salonId + "-SEED-" + clientId + "-" + amount, amount, date, method, cycleStart, nextDue, admin.lastInsertRowid);
      return ins.lastInsertRowid;
    };
    if (mode === 0) { // settled in one payment
      const pid = pay(pkg.price, cycleStart, ["cash","card","bank"][i % 3]);
      db.prepare("UPDATE payments SET balance_after=0, settlement_status='settled' WHERE id=?").run(pid);
    } else if (mode === 1) { // partial: half now
      const half = Math.round(pkg.price / 2);
      const pid = pay(half, cycleStart, "cash");
      db.prepare("UPDATE payments SET balance_after=?, settlement_status='partial' WHERE id=?").run(pkg.price - half, pid);
    } // mode 2: unpaid (overdue if past due)
    // Historical payment from the PREVIOUS cycle (before cycle_start, so it never
    // counts toward the current cycle's settlement) — feeds revenue charts.
    const prevPid = pay(pkg.price, d(-(i % 25) - 40), "bank");
    db.prepare("UPDATE payments SET balance_after=0, settlement_status='settled' WHERE id=?").run(prevPid);
  }
  // Appointments: 18 per salon, spread -7..+7 days around today.
  const TIMES = ["10:00", "11:00", "12:30", "14:00", "15:30", "17:00"];
  for (let i = 0; i < 18; i++) {
    const offset = (i % 15) - 7;
    const date = d(offset);
    const svcIdx = i % services.length;
    const svc = db.prepare("SELECT * FROM services WHERE id=?").get(services[svcIdx]);
    const stf = staffIds[i % staffIds.length];
    let status = "booked";
    if (offset < 0) status = i % 5 === 0 ? "no-show" : "completed";
    else if (i % 7 === 0) status = "cancelled";
    db.prepare(`INSERT INTO appointments (salon_id,client_id,service_id,staff_id,appointment_date,start_time,duration_minutes,price,status)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(salonId, clientIds[i % clientIds.length], svc.id, stf,
      date, TIMES[i % TIMES.length], svc.duration_minutes, svc.price, status);
  }
});
console.log("Seed complete: 3 salons, 72 clients, services, staff, products, appointments, payments + audit history.");
console.log("Logins: owner@salondesk.com/owner123 | admin@glowstudio.com/admin123 | admin@luxesalon.com/admin123 | admin@blushbeauty.com/admin123");

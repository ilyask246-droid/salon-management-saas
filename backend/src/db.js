// SQLite database layer (better-sqlite3). For production scale use
// database/schema.postgres.sql with the same tables on PostgreSQL.
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const DB_PATH = process.env.DB_PATH || path.join(__dirname, "..", "data", "salon.db");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS salons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL,
  owner_name TEXT, email TEXT, phone TEXT, address TEXT, city TEXT,
  status TEXT NOT NULL DEFAULT 'active', plan_tier TEXT NOT NULL DEFAULT 'starter',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  salon_id INTEGER REFERENCES salons(id),
  name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('super_admin','salon_admin','staff')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Packages / memberships (e.g. Monthly Glow Membership, Bridal Package).
CREATE TABLE IF NOT EXISTS packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  salon_id INTEGER NOT NULL REFERENCES salons(id),
  name TEXT NOT NULL, duration_days INTEGER NOT NULL DEFAULT 30, price REAL NOT NULL DEFAULT 0,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Services offered by the salon (haircut, facial, manicure…).
CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  salon_id INTEGER NOT NULL REFERENCES salons(id),
  name TEXT NOT NULL, category TEXT, price REAL NOT NULL DEFAULT 0,
  duration_minutes INTEGER NOT NULL DEFAULT 60, description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Stylists / therapists / makeup artists working at the salon.
CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  salon_id INTEGER NOT NULL REFERENCES salons(id),
  name TEXT NOT NULL, role TEXT, specialty TEXT, phone TEXT, email TEXT,
  commission_pct REAL NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  salon_id INTEGER NOT NULL REFERENCES salons(id),
  package_id INTEGER REFERENCES packages(id),
  full_name TEXT NOT NULL, email TEXT, phone TEXT, gender TEXT, date_of_birth TEXT,
  address TEXT, emergency_contact_name TEXT, emergency_contact_phone TEXT,
  join_date TEXT NOT NULL, cycle_start_date TEXT NOT NULL,
  fee_amount REAL NOT NULL DEFAULT 0, fee_paid_date TEXT, next_due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','vip','inactive','cancelled')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Appointments: one client + one service + one stylist at a date/time.
CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  salon_id INTEGER NOT NULL REFERENCES salons(id),
  client_id INTEGER NOT NULL REFERENCES clients(id),
  service_id INTEGER NOT NULL REFERENCES services(id),
  staff_id INTEGER REFERENCES staff(id),
  appointment_date TEXT NOT NULL, start_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  price REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'booked' CHECK(status IN ('booked','completed','cancelled','no-show')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Retail products sold at the salon (shampoo, serums, creams…).
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  salon_id INTEGER NOT NULL REFERENCES salons(id),
  name TEXT NOT NULL, brand TEXT, category TEXT,
  price REAL NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 0, low_stock_threshold INTEGER NOT NULL DEFAULT 5,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  salon_id INTEGER NOT NULL REFERENCES salons(id),
  client_id INTEGER NOT NULL REFERENCES clients(id),
  appointment_id INTEGER REFERENCES appointments(id),
  package_id INTEGER REFERENCES packages(id),
  invoice_no TEXT NOT NULL, amount REAL NOT NULL,
  payment_date TEXT NOT NULL, method TEXT NOT NULL DEFAULT 'cash'
    CHECK(method IN ('cash','card','bank','online')),
  period_from TEXT, period_to TEXT,
  balance_after REAL NOT NULL DEFAULT 0,
  settlement_status TEXT NOT NULL DEFAULT 'partial' CHECK(settlement_status IN ('partial','settled')),
  notes TEXT, recorded_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Audit history: one row per changed field (old -> new), plus create/payment events.
-- This powers the "History" block on the client detail page: what changed, by whom, when.
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  salon_id INTEGER, client_id INTEGER REFERENCES clients(id),
  entity_type TEXT NOT NULL DEFAULT 'client', entity_id INTEGER,
  action TEXT NOT NULL, field_name TEXT, old_value TEXT, new_value TEXT,
  changed_by_user_id INTEGER, changed_by_name TEXT, changed_by_role TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_clients_salon ON clients(salon_id, status);
CREATE INDEX IF NOT EXISTS idx_appointments_salon_date ON appointments(salon_id, appointment_date, status);
CREATE INDEX IF NOT EXISTS idx_appointments_client ON appointments(client_id);
CREATE INDEX IF NOT EXISTS idx_payments_salon_date ON payments(salon_id, payment_date);
CREATE INDEX IF NOT EXISTS idx_payments_client ON payments(client_id);
CREATE INDEX IF NOT EXISTS idx_audit_client ON audit_logs(client_id, created_at);
CREATE INDEX IF NOT EXISTS idx_services_salon ON services(salon_id, is_active);
CREATE INDEX IF NOT EXISTS idx_staff_salon ON staff(salon_id, is_active);
CREATE INDEX IF NOT EXISTS idx_products_salon ON products(salon_id, is_active);
`);
module.exports = db;

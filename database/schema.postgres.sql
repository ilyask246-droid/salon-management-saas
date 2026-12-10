-- PostgreSQL production schema (same tables as the SQLite dev database).
-- Tenant isolation: every business table carries salon_id. Enable Row-Level
-- Security and set `app.current_salon_id` per request/connection so the
-- database itself blocks cross-tenant reads even if app code has a bug.
CREATE TABLE salons (
  id BIGSERIAL PRIMARY KEY, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL,
  owner_name TEXT, email TEXT, phone TEXT, address TEXT, city TEXT,
  status TEXT NOT NULL DEFAULT 'active', plan_tier TEXT NOT NULL DEFAULT 'starter',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY, salon_id BIGINT REFERENCES salons(id),
  name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin','salon_admin','staff')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE packages (
  id BIGSERIAL PRIMARY KEY, salon_id BIGINT NOT NULL REFERENCES salons(id),
  name TEXT NOT NULL, duration_days INT NOT NULL DEFAULT 30, price NUMERIC(12,2) NOT NULL DEFAULT 0,
  description TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE services (
  id BIGSERIAL PRIMARY KEY, salon_id BIGINT NOT NULL REFERENCES salons(id),
  name TEXT NOT NULL, category TEXT, price NUMERIC(12,2) NOT NULL DEFAULT 0,
  duration_minutes INT NOT NULL DEFAULT 60, description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE staff (
  id BIGSERIAL PRIMARY KEY, salon_id BIGINT NOT NULL REFERENCES salons(id),
  name TEXT NOT NULL, role TEXT, specialty TEXT, phone TEXT, email TEXT,
  commission_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE clients (
  id BIGSERIAL PRIMARY KEY, salon_id BIGINT NOT NULL REFERENCES salons(id),
  package_id BIGINT REFERENCES packages(id),
  full_name TEXT NOT NULL, email TEXT, phone TEXT, gender TEXT, date_of_birth DATE,
  address TEXT, emergency_contact_name TEXT, emergency_contact_phone TEXT,
  join_date DATE NOT NULL, cycle_start_date DATE NOT NULL,
  fee_amount NUMERIC(12,2) NOT NULL DEFAULT 0, fee_paid_date DATE, next_due_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','vip','inactive','cancelled')),
  notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE appointments (
  id BIGSERIAL PRIMARY KEY, salon_id BIGINT NOT NULL REFERENCES salons(id),
  client_id BIGINT NOT NULL REFERENCES clients(id),
  service_id BIGINT NOT NULL REFERENCES services(id),
  staff_id BIGINT REFERENCES staff(id),
  appointment_date DATE NOT NULL, start_time TIME NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 60, price NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','completed','cancelled','no-show')),
  notes TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE products (
  id BIGSERIAL PRIMARY KEY, salon_id BIGINT NOT NULL REFERENCES salons(id),
  name TEXT NOT NULL, brand TEXT, category TEXT,
  price NUMERIC(12,2) NOT NULL DEFAULT 0, cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  stock_qty INT NOT NULL DEFAULT 0, low_stock_threshold INT NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE payments (
  id BIGSERIAL PRIMARY KEY, salon_id BIGINT NOT NULL REFERENCES salons(id),
  client_id BIGINT NOT NULL REFERENCES clients(id),
  appointment_id BIGINT REFERENCES appointments(id),
  package_id BIGINT REFERENCES packages(id), invoice_no TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL, payment_date DATE NOT NULL,
  method TEXT NOT NULL DEFAULT 'cash' CHECK (method IN ('cash','card','bank','online')),
  period_from DATE, period_to DATE, balance_after NUMERIC(12,2) NOT NULL DEFAULT 0,
  settlement_status TEXT NOT NULL DEFAULT 'partial' CHECK (settlement_status IN ('partial','settled')),
  notes TEXT, recorded_by BIGINT REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY, salon_id BIGINT, client_id BIGINT REFERENCES clients(id),
  entity_type TEXT NOT NULL DEFAULT 'client', entity_id BIGINT, action TEXT NOT NULL,
  field_name TEXT, old_value TEXT, new_value TEXT,
  changed_by_user_id BIGINT, changed_by_name TEXT, changed_by_role TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_clients_salon ON clients(salon_id, status);
CREATE INDEX idx_appointments_salon_date ON appointments(salon_id, appointment_date, status);
CREATE INDEX idx_appointments_client ON appointments(client_id);
CREATE INDEX idx_payments_salon_date ON payments(salon_id, payment_date);
CREATE INDEX idx_payments_client ON payments(client_id);
CREATE INDEX idx_audit_client ON audit_logs(client_id, created_at);
CREATE INDEX idx_services_salon ON services(salon_id, is_active);
CREATE INDEX idx_staff_salon ON staff(salon_id, is_active);
CREATE INDEX idx_products_salon ON products(salon_id, is_active);
-- Row-Level Security (apply per table):
-- ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY tenant_isolation ON clients
--   USING (salon_id = current_setting('app.current_salon_id')::bigint);
-- Repeat for payments, appointments, packages, services, staff, products, audit_logs.
-- Super-admin queries should run under a BYPASSRLS role or set app.current_salon_id per salon.

# GlowDesk — Salon & Spa Management SaaS

A complete **multi-tenant Salon & Spa Management SaaS**: every salon is a separate client (tenant) with its own dashboard, clients, appointment book, services, staff, finance, payments, analytics, audit history, and date-range exports. Built to sell to real salons: onboard a salon in minutes, import its clients, book appointments without double-booking a stylist, take payments with settlement tracking, and export reports for any date range.

## Screenshots

> _Placeholder — add screenshots of the Dashboard, Clients table, Client detail + History, Appointments book, and Finance pages here (drop PNGs in `docs/screenshots/` and link them)._

## Features

- **Multi-tenant isolation** — every query is scoped by `salon_id`; salon admins/staff are pinned to their own salon (cross-tenant requests return `403`). The SaaS owner (super admin) switches between salons.
- **Per-salon dashboard** — KPI cards (appointments today, revenue this month, new clients, no-shows, renewals due in 7 days, overdue, outstanding balance), revenue & new-client charts, package distribution, today's appointment book.
- **Clients table (rows/columns)** — total count, search, status filter, **server-side pagination: 10 per page by default, selectable 10/25/50/100 (hard max 100)** to keep API latency low.
- **Client onboarding** — name, contact, package, join date, fee amount, fee paid date, next due date (auto-calculated from package duration), emergency contact, optional initial payment. Bulk CSV import supported (`clients-import-template.csv`).
- **Appointment booking** — pick client + service + stylist + date/time; price and duration default from the service; **double-booking protection** (same stylist, overlapping time → `409`); one-click status changes (completed / cancelled / no-show).
- **Services & staff** — service menu with category, price and duration; stylists/therapists with role, specialty and commission %; retail product inventory with low-stock warnings and restocking.
- **Packages / memberships** — Monthly / Quarterly / Annual glow packages with duration and price; renewal flow starts a new billing cycle.
- **Payment settlement logic** — record cash/card/bank/online payments with invoice numbers (optionally linked to an appointment); partial payments leave a balance; when cycle payments reach the fee the client becomes **settled** (balance = 0); overdue is auto-detected after the due date.
- **Client detail page** — complete editable profile, settlement summary, payment history, appointment history, renew package, and a **History block**: every edit shows *what field changed, old → new value, edited by whom, at what date/time* (stored in `audit_logs`).
- **Finance** — revenue today/month/total, revenue by method and by month, recent payments, package management.
- **Exports** — pick a **From/To date range** + **CSV or Excel (XLSX)**; only records inside the range are downloaded (clients by join date, payments by payment date, appointments by appointment date).
- **Roles & security** — JWT auth, bcrypt passwords, `super_admin` / `salon_admin` / `staff`, Helmet headers, rate limiting, CORS locked to your domain, `/health` + `/ready` endpoints, graceful shutdown.
- **Production-ready** — Docker Compose (dev + prod with Caddy auto-HTTPS + Postgres), GitHub Actions CI + SSH deploy, daily DB backup script, Render blueprint.

## Tech stack

| Layer | Tech |
|---|---|
| Backend | Node.js, Express, JWT, bcryptjs, ExcelJS |
| Database | SQLite (better-sqlite3) for zero-setup local run; PostgreSQL schema (`database/schema.postgres.sql`, with Row-Level Security notes) for production scale |
| Frontend | React + Vite, React Router, Recharts |
| Deploy | Docker, Caddy (auto-HTTPS), GitHub Actions, Render/Railway/Hetzner |

## Local setup

```bash
# 1) Backend — http://localhost:4001
cd backend
npm install
cp .env.example .env
npm run seed        # 3 demo salons × 24 clients + appointments
npm start

# 2) Frontend — http://localhost:5174  (new terminal)
cd frontend
npm install
npm run dev
```

Run the smoke tests (login, pagination, audit history, settlement, appointments + double-booking, exports, tenant isolation):

```bash
cd backend && npm test
```

## Demo logins

| Role | Email | Password |
|---|---|---|
| SaaS Owner (super_admin) | `owner@salondesk.com` | `owner123` |
| Salon Admin — Glow Studio | `admin@glowstudio.com` | `admin123` |
| Salon Admin — Luxe Salon & Spa | `admin@luxesalon.com` | `admin123` |
| Salon Admin — Blush Beauty Bar | `admin@blushbeauty.com` | `admin123` |
| Staff | `staff1@salondesk.com` | `staff123` |

> ⚠️ **Demo credentials are for local testing only. Change/remove them before production** — create your real super admin with `npm run create-super-admin` (see Deployment below) and never seed demo data on a live server.

## API endpoints

All endpoints are under `/api` and require `Authorization: Bearer <JWT>` (except login/register). Super admins select a salon with the `X-Salon-Id` header or `?salon_id=`.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/login` | Login → JWT |
| GET | `/auth/me` | Current user |
| POST | `/auth/register-salon` | Create salon tenant + salon_admin + default packages & services |
| GET/POST | `/salons` | List salons (paginated, with client/appointment/revenue totals) / create (super admin) |
| GET/PUT | `/salons/:id` | Salon details / update |
| GET/POST/PUT/DELETE | `/packages` | Packages / memberships for the salon |
| GET/POST/PUT/DELETE | `/services` | Service menu (category, price, duration) |
| GET/POST/PUT/DELETE | `/staff` | Stylists & therapists (role, specialty, commission) |
| GET/POST/PUT/DELETE | `/products` | Retail inventory (price, cost, stock, low-stock flag) |
| GET | `/clients?page&limit&search&status&package_id&from&to` | Clients table (server-side pagination) |
| POST | `/clients` | Onboard client (optional `initial_payment`) |
| POST | `/clients/import` | Bulk import `{ rows: [...] }` (see template CSV) |
| GET | `/clients/:id` | Client detail + settlement + payments + appointments |
| PUT | `/clients/:id` | Edit client (writes field-level audit history) |
| DELETE | `/clients/:id` | Cancel client (soft delete) |
| POST | `/clients/:id/renew` | Start a new package billing cycle |
| GET | `/clients/:id/history` | Audit history: field, old → new, by whom, when |
| GET | `/clients/:id/payments` · `/clients/:id/appointments` | Client's payments / appointments |
| GET | `/appointments?page&limit&date&status&staff_id&client_id&search` | Appointment book (paginated) |
| GET | `/appointments/today?date=YYYY-MM-DD` | Today's appointment book |
| POST | `/appointments` | Book appointment (double-booking → 409) |
| GET/PUT/DELETE | `/appointments/:id` | Appointment detail / edit / cancel |
| POST | `/appointments/:id/status` | Set status: booked / completed / cancelled / no-show |
| GET | `/payments?page&limit&from&to&method&client_id` | Payments (paginated, with total amount) |
| POST | `/payments` | Record payment with settlement calculation (optional `appointment_id`) |
| GET/DELETE | `/payments/:id` | Payment detail / delete |
| GET | `/analytics/overview` | KPI totals for the dashboard |
| GET | `/analytics/revenue-by-month` · `/analytics/clients-by-month` · `/analytics/package-distribution` · `/analytics/service-popularity` · `/analytics/appointments-by-day` | Chart data |
| GET | `/analytics/renewals-due?days=7` · `/analytics/overdue` | Renewals due & overdue client lists |
| GET | `/analytics/finance` | Revenue today/month/total, by method, recent payments |
| GET | `/exports/clients?from&to&format=csv\|xlsx` | Clients export — **only join dates in range** |
| GET | `/exports/payments?from&to&format=csv\|xlsx` | Payments export — **only payment dates in range** |
| GET | `/exports/appointments?from&to&format=csv\|xlsx` | Appointments export — **only appointment dates in range** |
| GET | `/health` · `/ready` | Health checks (root path, no auth) |

### Pagination

`?page=1&limit=10` — limit defaults to 10 and is **clamped to 1–100**. Responses include `meta: { total, page, limit, totalPages }` so the UI can show "Showing 1–10 of 72 · Page 1/8" with a 10/25/50/100 selector.

### Settlement logic

A client owes `fee_amount` per package billing cycle `[cycle_start_date, next_due_date]`. `balance_due = fee − payments in cycle`. Balance `0` → **settled**; partial payment → **partial** with remaining balance; balance > 0 after the due date → **overdue**. Each payment stores `balance_after` and `settlement_status`, plus an invoice number. Walk-in clients with no package owe 0 and are always settled.

### Audit history

Every create, field edit, status change, renewal, appointment booking/status change and payment writes to `audit_logs` with `field_name`, `old_value`, `new_value`, `changed_by_name`, `changed_by_role`, and timestamp — shown as the History timeline on the client page.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `PORT` | backend | API port (default 4001) |
| `JWT_SECRET` | backend | JWT signing secret — **use a long random value in production** |
| `JWT_EXPIRES` | backend | Token lifetime (default `7d`) |
| `DB_PATH` | backend | SQLite file path (local/dev) |
| `CORS_ORIGIN` | backend | Allowed frontend origin(s), comma-separated |
| `DOMAIN` | prod compose | Your domain for Caddy HTTPS |
| `POSTGRES_PASSWORD` | prod compose | Postgres password |
| `SUPER_ADMIN_EMAIL/PASSWORD/NAME` | create-super-admin | First production owner account |

## Docker deployment

```bash
# Development stack
docker compose up --build

# Production stack (Caddy auto-HTTPS + Postgres + API + frontend)
cp .env.production.example .env.production   # edit EVERY value
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

## Deploy from GitHub

**Push this project to GitHub:**

```bash
git init
git add .
git commit -m "Initial commit: Salon & Spa Management SaaS (GlowDesk)"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/salon-management-saas.git
git push -u origin main
```

**Then deploy:**

- **Hetzner VPS (recommended for real salons, ~€3.79/mo)** — clone the repo on the server, set `.env.production`, run the prod compose file; Caddy handles HTTPS. GitHub Actions (`.github/workflows/deploy.yml`) can auto-deploy on every push to `main` via SSH.
- **Render** — New → Blueprint → select the repo (`render.yaml` included); set `CORS_ORIGIN` after the frontend URL is known.
- **Railway** — New Project → Deploy from GitHub repo; add the env vars above. Note: reviews reported an Oct 2026 Railway env-var security incident — rotate secrets and prefer a VPS for real client data.

> Pricing figures are approximate 2026 context — always verify current pricing at the provider.

## Project structure

```
salon-management-saas/
├── backend/
│   ├── src/
│   │   ├── server.js            # Express app, security, health, graceful shutdown
│   │   ├── db.js                # SQLite schema (salons, users, clients, appointments…)
│   │   ├── seed.js              # Demo data: 3 salons × 24 clients + appointments
│   │   ├── create-super-admin.js
│   │   ├── middleware/auth.js   # JWT, roles, tenant isolation
│   │   ├── routes/              # auth, salons, packages, services, staff, clients,
│   │   │                        # appointments, products, payments, analytics, exports
│   │   └── utils/               # pagination, settlement, audit diff
│   └── test/smoke.test.js
├── frontend/
│   └── src/                     # pages: Dashboard, Clients, ClientDetail, Appointments,
│                                # Services, Staff, Payments, Finance, Exports, Salons
├── database/schema.postgres.sql
├── scripts/                     # backup-db.sh (daily, 14-day rotation), deploy.sh
├── .github/workflows/           # ci.yml (tests + build), deploy.yml (SSH deploy)
├── docker-compose.yml           # dev stack
├── docker-compose.prod.yml      # prod: Caddy + Postgres + API + frontend
├── Caddyfile
├── render.yaml
├── clients-import-template.csv
└── README.md
```

## License

MIT — see `LICENSE`. You own your deployment and your salons' data; salons own their client data (export it for them on offboarding via the Exports page).

# Inventory backend

Organization scoped FastAPI API using Python 3.12+, Microsoft SQL Server (MSSQL), SQLAlchemy 2, Alembic, Pydantic 2, PyJWT and Argon2id.

## Current implementation status

Implemented: organization registration and settings, admin user provisioning and role changes, access JWTs, rotating opaque refresh cookies, CSRF checks for refresh/logout, product/category/supplier/location endpoints, inventory adjustments and transfers, stock ledger, sales with atomic stock deduction and idempotency, payment collection, purchase receiving, returns/refunds, dashboard summary, audit records, CORS allowlist and API rate limiting.

Not complete: password reset delivery/verification, invite acceptance, separate reusable role/permission tables, payment provider reconciliation, image upload/storage, and full finance/reporting coverage. The React frontend in `../inventory-studio` is wired to this API (see "React integration" below); treat the whole system as an implementation baseline, not a production-ready release, until the remaining items and deployment review are completed.

## Structure

```text
backend/
  app/
    api/v1/endpoints/  # thin REST handlers
    core/              # settings, DB, security, permissions, logging
    models/            # normalized SQLAlchemy entities
    schemas/           # Pydantic request/response contracts
    services/          # inventory and audit workflows
  alembic/versions/    # schema revisions
  tests/               # SQL Server API integration tests
```

## Data relationships

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ USERS : contains
  ORGANIZATIONS ||--o{ CATEGORIES : defines
  ORGANIZATIONS ||--o{ PRODUCTS : owns
  CATEGORIES ||--o{ PRODUCTS : classifies
  ORGANIZATIONS ||--o{ SUPPLIERS : owns
  ORGANIZATIONS ||--o{ STOCK_LOCATIONS : owns
  PRODUCTS ||--o{ INVENTORY : balances
  STOCK_LOCATIONS ||--o{ INVENTORY : stores
  PRODUCTS ||--o{ STOCK_MOVEMENTS : records
  ORGANIZATIONS ||--o{ SALES : records
  SALES ||--|{ SALE_ITEMS : contains
  PRODUCTS ||--o{ SALE_ITEMS : sold
  SALES ||--o{ PAYMENTS : settles
  ORGANIZATIONS ||--o{ PURCHASES : records
  SUPPLIERS ||--o{ PURCHASES : supplies
  PURCHASES ||--|{ PURCHASE_ITEMS : contains
  PURCHASE_ITEMS ||--o{ STOCK_MOVEMENTS : received_as
  SALES ||--o{ RETURNS : may_have
  RETURNS ||--|{ RETURN_ITEMS : contains
  USERS ||--o{ REFRESH_TOKENS : owns
  ORGANIZATIONS ||--o{ AUDIT_LOGS : audits
```

Every business query is scoped to the organization in the authenticated user record. SKU, sale reference and idempotency keys are unique inside an organization. Stock balances have a unique organization/product/location key; SQL Server update locks (`WITH (UPDLOCK, ROWLOCK)`) serialize updates and a nonnegative check prevents negative balances. (MSSQL foreign keys use `NO ACTION`, its equivalent of `RESTRICT`.) Each change appends a movement row in the same database transaction. Prices, amounts and quantities use `NUMERIC` and Python `Decimal`.

## API catalogue

All routes use `/api/v1`. `Bearer` access tokens are needed except registration, login, refresh, logout, and `/health`.

| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | Liveness response |
| POST | `/auth/register` | Create organization, first admin and default location |
| POST | `/auth/login` | Login with organization UUID, email and password |
| POST | `/auth/refresh` | Rotate refresh cookie; requires matching `X-CSRF-Token` |
| POST | `/auth/logout` | Revoke refresh cookie; requires CSRF header |
| GET | `/auth/me` | Current user |
| GET | `/auth/organization` | Current organization |
| PATCH | `/auth/profile` | Change current user name/email |
| POST | `/auth/password` | Change password and revoke refresh tokens |
| GET/POST | `/users` | List/create members (admin) |
| PATCH | `/users/{member_id}` | Change name, role or activation (admin) |
| PATCH | `/settings/organization` | Update organization profile (admin) |
| GET/POST | `/categories` | List/create categories |
| GET/POST | `/customers` | Search/list/create customers |
| GET | `/customers/{customer_id}` | Read a customer |
| GET/POST | `/products` | Search/list/create products |
| GET/PATCH/DELETE | `/products/{product_id}` | Read, update or archive a product |
| GET/POST | `/suppliers` | List/create suppliers |
| GET/POST | `/stock-locations` | List/create locations |
| GET | `/inventory` | Current location balances |
| POST | `/inventory/adjustments` | Audited stock adjustment |
| POST | `/inventory/transfers` | Atomic location transfer |
| GET | `/stock-movements` | Paginated stock ledger |
| GET/POST | `/sales` | List/create sales; create requires `idempotency_key` |
| GET | `/sales/{sale_id}` | Read sale lines and payments |
| POST | `/sales/{sale_id}/payments` | Add a partial payment |
| POST | `/sales/{sale_id}/cancel` | Cancel an unpaid sale and restore stock |
| GET/POST | `/sales/{sale_id}/returns` | List/create sale returns and refund records |
| GET/POST | `/purchases` | List/create purchase orders |
| POST | `/purchases/{purchase_id}/receive` | Receive all or part of ordered quantities into a location |
| POST | `/purchases/{purchase_id}/payments` | Record supplier payment installments |
| GET | `/dashboard` | Product, stock, valuation, sales and low stock summary |
| GET | `/reports/sales-trend` | Daily totals for a selected number of days |
| GET | `/reports/best-selling` | Best selling products |
| GET | `/reports/purchases-summary` | Purchase count/value by status |

Successful resource creation returns `201`; invalid data returns `422`; missing or cross-organization records return `404`; insufficient stock or conflicting state returns `409`.

## Install and configure

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Create a SQL Server database and a least-privilege SQL login/application role, and install the Microsoft ODBC Driver 18 for SQL Server. Generate a signing key with `python -c "import secrets; print(secrets.token_urlsafe(48))"`, then set `JWT_SECRET_KEY` in `.env`. Set `DATABASE_URL` to an `mssql+pyodbc://...` URL (see `.env.example`; `TrustServerCertificate=yes` is for local development only — remove it and present a trusted certificate in production). Use distinct credentials and a different database for tests. Do not commit `.env`.

## Environment variables

| Variable | Purpose |
|---|---|
| `APP_ENV` | `development`, `test` or `production` |
| `APP_NAME` | OpenAPI title |
| `DATABASE_URL` | SQLAlchemy SQL Server (pyodbc) DSN |
| `JWT_SECRET_KEY` | Random signing secret; at least 32 bytes in production |
| `JWT_ALGORITHM` | Currently restricted to HS256 |
| `ACCESS_TOKEN_MINUTES` | Access token lifetime (default 15) |
| `REFRESH_TOKEN_DAYS` | Refresh token lifetime (default 30) |
| `FRONTEND_ORIGINS` | JSON list of explicitly trusted origins |
| `COOKIE_SECURE` | Must be true in production |
| `MAX_REQUEST_BYTES` | Content-Length request cap |
| `RATE_LIMIT` | SlowAPI default limit, e.g. `60/minute` |

## Migrations and run

```powershell
alembic upgrade head
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

OpenAPI is available at `/docs` outside production. Production disables interactive docs. Use TLS at the trusted reverse proxy, configure only the real frontend origins, restrict SQL Server (TCP 1433) to the application network, run migrations as a deployment step, and run the service as a non-root account.

The initial revision builds tables in dependency order from the reviewed ORM metadata. Future schema changes must be added as new Alembic revisions and reviewed before deployment; do not call `Base.metadata.create_all()` from the running application.

## Tests

Tests require a dedicated SQL Server database whose name contains `test`; the fixture refuses other DSNs and rolls each test transaction back.

```powershell
$env:TEST_DATABASE_URL = "mssql+pyodbc://inventory_test:...@localhost:1433/inventory_test?driver=ODBC+Driver+18+for+SQL+Server&TrustServerCertificate=yes"
pytest
```

The integration suite covers registration/login, tenant isolation, sale idempotency/stock rollback, purchase receiving, role enforcement and sale returns. Concurrency, refresh-token replay/expiry, and full payment workflows still need additional integration coverage before release.

## Backup and restore

Use managed SQL Server backups or scheduled full `BACKUP DATABASE [inventory] TO DISK = '<path>'` (via SSMS or `sqlcmd`) to encrypted storage with restricted access and retention. Restore with `RESTORE DATABASE [<target>] FROM DISK = '<backup-file>' WITH REPLACE` into a new isolated database, then verify row counts and application health before cutover. Test restore procedures regularly. Do not store credentials in command history or deployment logs.

## React integration

The React frontend in `../inventory-studio` is connected to this API: it sends `Authorization: Bearer <token>` for API calls (access token kept in memory only, never local storage), uses `fetch` with `credentials: 'include'` for the HttpOnly refresh cookie, and copies the readable `csrf_token` cookie into `X-CSRF-Token` for refresh/logout. Login requires the organization UUID returned during registration (the UI shows it after registration and remembers only that non-secret identifier). In development the Vite proxy forwards `/api` to this backend so both share an origin; in production serve the SPA behind the same origin/reverse proxy, or set the frontend's public `VITE_API_BASE_URL` and list the SPA origin in `FRONTEND_ORIGINS`. No backend secrets (database credentials, `JWT_SECRET_KEY`) exist in the frontend bundle.

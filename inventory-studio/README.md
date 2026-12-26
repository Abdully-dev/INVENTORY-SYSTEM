# Inventory Studio frontend

React + TypeScript + Vite SPA, connected to the FastAPI backend in `../backend`
(SQL Server via SQLAlchemy/pyodbc). Business data is loaded from the API after
sign-in; there is no demo dataset anymore.

## Run

```powershell
# terminal 1 — backend (from ../backend, after `alembic upgrade head`)
uvicorn app.main:app --host 127.0.0.1 --port 8000

# terminal 2 — frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to the backend
```

Create an account via **Get started** (Step 1 account → Step 2 business).
Registration returns an **Organization ID** — save it; you must enter it
together with your email/password on every future sign-in (the backend
scopes logins by organization). `npm run build` produces the production
bundle; serve it behind the same origin as the API (reverse proxy) or set
the public `VITE_API_BASE_URL` (see `.env.example`).

## Security: no backend secrets in the frontend

- Nothing in this directory contains backend credentials. The `DATABASE_URL`,
  JWT signing key, and all server configuration live only in `../backend/.env`.
  Anything prefixed `VITE_` is compiled into the browser bundle — treat it as
  public and never put secrets there.
- The access token is kept **in memory only** (`src/lib/api.ts`) — never in
  `localStorage`/`sessionStorage`. The refresh token is an **HttpOnly cookie**
  set by the backend (JS cannot read it); sessions are restored silently via
  `POST /auth/refresh` with the readable `csrf_token` cookie echoed back as
  `X-CSRF-Token`.
- The only browser-storage items are the theme preference and the
  Organization ID (a workspace identifier, not a credential).
- Passwords are sent only to the backend login/register endpoints over the
  API connection and are never stored in the browser.

## Configuration

See `.env.example`. `VITE_API_BASE_URL` (public, optional) overrides the API
origin; `API_PROXY_TARGET` (dev-server only, not bundled) sets where the Vite
proxy forwards `/api` requests.

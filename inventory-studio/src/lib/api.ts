// Public API client for the Inventory backend.
//
// Security model (by design):
// - This module contains NO backend secrets. The database credentials, JWT
//   signing key, and all server configuration live only on the backend and
//   are never imported, embedded, or requested by the frontend.
// - The short-lived access token is kept ONLY in module memory (never
//   localStorage/sessionStorage), so a page reload drops it and the session
//   is restored via the backend's httpOnly refresh-token cookie, which
//   JavaScript cannot read.
// - State-changing auth calls (refresh/logout) echo the readable csrf_token
//   cookie back as X-CSRF-Token (double-submit), per the backend contract.
//
// API_BASE is a public, non-secret origin (empty = same-origin, which is how
// the Vite dev/preview proxy and typical reverse-proxy deployments serve it).

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined ?? '').replace(/\/$/, '')

let accessToken: string | null = null
export function setAccessToken(token: string | null): void { accessToken = token }
export function hasAccessToken(): boolean { return accessToken !== null }

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function csrfToken(): string | null {
  const m = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/)
  return m ? decodeURIComponent(m[1]) : null
}

function errorMessage(status: number, body: unknown): string {
  if (body && typeof body === 'object') {
    const detail = (body as { detail?: unknown }).detail
    if (typeof detail === 'string' && detail.trim()) return detail
    if (Array.isArray(detail)) {
      const msgs = detail.map(d => (d && typeof d === 'object' && 'msg' in d ? String((d as { msg: unknown }).msg) : '')).filter(Boolean)
      if (msgs.length) return msgs.join('; ')
    }
  }
  return `Request failed (${status}). Please try again.`
}

let refreshPromise: Promise<boolean> | null = null
export function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const csrf = csrfToken()
      if (!csrf) return false
      try {
        const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'X-CSRF-Token': csrf },
        })
        if (!res.ok) return false
        const data = await res.json()
        accessToken = typeof data?.access_token === 'string' ? data.access_token : null
        return accessToken !== null
      } catch {
        return false
      }
    })().finally(() => { refreshPromise = null })
  }
  return refreshPromise
}

async function request(path: string, init: RequestInit = {}, retry = true): Promise<any> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers = new Headers(init.headers ?? undefined)
  if (init.body !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = csrfToken()
    if (csrf) headers.set('X-CSRF-Token', csrf)
  }

  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers, credentials: 'include' })
  } catch {
    throw new ApiError(0, 'Could not reach the backend. Is the API server running?')
  }

  // Access token expired: silently rotate via the refresh cookie once, then retry.
  if (res.status === 401 && retry && !path.startsWith('/api/v1/auth/')) {
    if (await refreshSession()) return request(path, init, false)
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(res.status, errorMessage(res.status, body))
  }
  if (res.status === 204) return null
  return res.json()
}

export const api = {
  get: (path: string) => request(path),
  post: (path: string, body?: unknown) => request(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: (path: string, body?: unknown) => request(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) }),
  delete: (path: string) => request(path, { method: 'DELETE' }),
}

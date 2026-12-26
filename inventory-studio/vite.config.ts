import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Dev/preview only: proxies /api to the backend so the SPA and API share an
// origin (cookies/CSRF work without CORS). `API_PROXY_TARGET` has no VITE_
// prefix, so it is read only here on the dev server and is never bundled
// into the client. It is a public backend address, not a credential.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.API_PROXY_TARGET || 'http://localhost:8000'
  const proxy = { '/api': { target, changeOrigin: true } }
  return {
    plugins: [react(), tailwindcss()],
    server: { proxy },
    preview: { proxy },
  }
})

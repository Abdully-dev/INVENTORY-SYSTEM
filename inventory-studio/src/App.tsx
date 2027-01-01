import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom'
import { AppProvider } from './context/AppContext'
import { useApp } from './context/app-context'
import { AppLayout } from './layout/AppLayout'
import { Splash, Welcome, Register, Login, Forgot, Setup, Complete } from './pages/auth'
import { Dashboard } from './pages/dashboard'
import { Inventory, Products } from './pages/inventory'
import { Sales, Purchases, Customers, Suppliers } from './pages/commerce'
import { Accounting, Expenses, Reports } from './pages/finance'
import { Settings } from './pages/settings'

function Loading() {
  return <main className="flex min-h-[100svh] items-center justify-center px-6"><p className="text-sm font-bold" style={{ color: 'var(--muted)' }}>Loading your workspace…</p></main>
}

function Guard({ children }: { children: React.ReactNode }) {
  const { signedIn, authReady, dataReady } = useApp()
  if (!authReady) return <Loading />
  if (!signedIn) return <Navigate to="/login" replace />
  if (!dataReady) return <Loading />
  return <>{children}</>
}

// /setup and /complete follow registration: allow signed-in users, or an
// in-memory registration draft from Step 1 (never persisted to storage).
function DraftGuard({ children }: { children: React.ReactNode }) {
  const { signedIn, authReady, hasRegDraft } = useApp()
  if (!authReady) return <Loading />
  return (signedIn || hasRegDraft) ? <>{children}</> : <Navigate to="/register" replace />
}

function NotFound() {
  return (
    <main className="relative flex min-h-[100svh] items-center justify-center px-6 text-center">
      <div>
        <p className="text-sm font-bold" style={{ color: 'var(--muted)' }}>404</p>
        <h1 className="text-2xl font-extrabold tracking-tight mt-1">Page not found</h1>
        <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>This page doesn’t exist in your workspace.</p>
        <div className="mt-6"><Link to="/" className="grad-btn px-6 py-2.5 text-sm">Go home</Link></div>
      </div>
    </main>
  )
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Splash />} />
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/register" element={<Register />} />
          <Route path="/login" element={<Login />} />
          <Route path="/forgot" element={<Forgot />} />
          <Route path="/setup" element={<DraftGuard><Setup /></DraftGuard>} />
          <Route path="/complete" element={<DraftGuard><Complete /></DraftGuard>} />
          <Route path="/app" element={<Guard><AppLayout /></Guard>}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="products" element={<Products />} />
            <Route path="sales" element={<Sales />} />
            <Route path="purchases" element={<Purchases />} />
            <Route path="customers" element={<Customers />} />
            <Route path="suppliers" element={<Suppliers />} />
            <Route path="accounting" element={<Accounting />} />
            <Route path="expenses" element={<Expenses />} />
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  )
}

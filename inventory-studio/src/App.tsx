import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AppProvider } from './context/AppContext'
import { useApp } from './context/app-context'
import { AppLayout } from './layout/AppLayout'
import { Splash, Welcome, Register, Login, Forgot, Setup, Complete } from './pages/auth'
import { Dashboard } from './pages/dashboard'
import { Inventory, Products } from './pages/inventory'
import { Sales, Purchases, Customers, Suppliers } from './pages/commerce'
import { Accounting, Reports } from './pages/finance'
import { Assistant } from './pages/assistant'
import { Settings } from './pages/settings'

function Guard({ children }: { children: React.ReactNode }) {
  const { signedIn } = useApp()
  return signedIn ? <>{children}</> : <Navigate to="/login" replace />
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
          <Route path="/setup" element={<Setup />} />
          <Route path="/complete" element={<Complete />} />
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
            <Route path="reports" element={<Reports />} />
            <Route path="assistant" element={<Assistant />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  )
}

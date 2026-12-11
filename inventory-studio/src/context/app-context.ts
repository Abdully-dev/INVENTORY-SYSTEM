import { createContext, useContext } from 'react'
import type { Product, Sale, Purchase, Customer, Supplier, Tx, Business } from '../lib/types'

export type Theme = 'light' | 'dark'
export interface AppState {
  theme: Theme; toggleTheme: () => void
  userName: string; email: string; business: Business; role: string
  products: Product[]; sales: Sale[]; purchases: Purchase[]; customers: Customer[]; suppliers: Supplier[]; txs: Tx[]
  signedIn: boolean
  setDraft: (n: string, e: string) => void
  completeSignIn: (name?: string, email?: string) => void
  setBusiness: (b: Business) => void; setRole: (r: string) => void
  addProduct: (p: Product) => void; updateProduct: (p: Product) => void; deleteProduct: (id: string) => void
  addSale: (s: Sale, productId?: string, qty?: number) => void
  updateSale: (s: Sale) => void
  addPurchase: (p: Purchase, productId?: string, qty?: number) => void
  addCustomer: (c: Customer) => void; addSupplier: (s: Supplier) => void
  signOut: () => void
  toast: string; showToast: (m: string) => void
}

// Context lives in its own module so Vite HMR replacing the provider file
// can never split the context identity ("useApp outside provider" crash).
export const AppCtx = createContext<AppState | null>(null)
export function useApp(): AppState {
  const c = useContext(AppCtx)
  if (!c) throw new Error('useApp outside provider')
  return c
}

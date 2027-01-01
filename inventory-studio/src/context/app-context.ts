import { createContext, useContext } from 'react'
import type { Product, Sale, Purchase, Customer, Supplier, Tx, Business, StockLocation, Expense, AccountingSummary } from '../lib/types'

export type Theme = 'light' | 'dark'
export interface AppState {
  theme: Theme; toggleTheme: () => void
  userName: string; email: string; business: Business; role: string
  products: Product[]; sales: Sale[]; purchases: Purchase[]; customers: Customer[]; suppliers: Supplier[]; txs: Tx[]
  expenses: Expense[]; accountingSummary: AccountingSummary
  locations: StockLocation[]
  signedIn: boolean; authReady: boolean; dataReady: boolean
  hasRegDraft: boolean
  startRegistration: (fullName: string, email: string, password: string) => void
  register: (b: Business) => Promise<boolean>
  login: (identifier: string, password: string) => Promise<boolean>
  setBusiness: (b: Business) => Promise<boolean>; setRole: (r: string) => void
  addProduct: (p: Product) => Promise<boolean>; updateProduct: (p: Product) => Promise<boolean>; deleteProduct: (id: string) => Promise<boolean>
  addSale: (s: Sale, productId?: string, qty?: number) => Promise<boolean>
  updateSale: (s: Sale, paymentAmount?: number) => Promise<boolean>
  addPurchase: (p: Purchase, productId?: string, qty?: number) => Promise<boolean>
  addCustomer: (c: Customer) => Promise<boolean>; addSupplier: (s: Supplier) => Promise<boolean>
  addExpense: (e: Omit<Expense, 'id'>) => Promise<boolean>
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

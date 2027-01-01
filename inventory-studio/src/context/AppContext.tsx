import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Product, Business, Sale, Purchase, Customer, Supplier, Tx, StockLocation, Expense, AccountingSummary } from '../lib/types'
import { AppCtx, type AppState, type Theme } from './app-context'
import { api, ApiError, refreshSession, setAccessToken } from '../lib/api'

// All business data comes from the backend API. The browser stores only the
// non-sensitive theme preference. Access tokens live in memory in lib/api;
// passwords are never persisted anywhere in the browser.

const dec = (v: unknown): number => { const n = parseFloat(String(v ?? '0')); return Number.isFinite(n) ? n : 0 }
const isoDate = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 10) : '')
const localToday = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const mapRole = (r: string): string => r === 'admin' ? 'Owner' : r === 'manager' ? 'Inventory manager' : r === 'cashier' ? 'Employee' : r
const loadTheme = (): Theme => { try { return localStorage.getItem('is:theme') === 'dark' ? 'dark' : 'light' } catch { return 'light' } }
const newIdempotencyKey = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [userName, setUserName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRoleState] = useState('Employee')
  const [business, setBusinessState] = useState<Business>({ name: '', type: '', country: '', currency: '' })
  const [products, setProducts] = useState<Product[]>([])
  const [sales, setSales] = useState<Sale[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [txs, setTxs] = useState<Tx[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [accountingSummary, setAccountingSummary] = useState<AccountingSummary>({ todaySales: 0, grossRevenue: 0, totalRevenue: 0, totalRefunds: 0, totalCogs: 0, totalPurchases: 0, totalExpenses: 0, netProfit: 0, stockValuation: 0 })
  const [locations, setLocations] = useState<StockLocation[]>([])
  const [signedIn, setSignedIn] = useState(false)
  const [authReady, setAuthReady] = useState(false)
  const [dataReady, setDataReady] = useState(false)
  const [hasRegDraft, setHasRegDraft] = useState(false)
  const [toast, setToast] = useState('')
  // Registration details (incl. password) are held in memory only between
  // Step 1 and Step 2 and cleared as soon as registration completes.
  const regDraft = useRef<{ fullName: string; email: string; password: string } | null>(null)
  const locationsRef = useRef<StockLocation[]>([])
  const stockByProductRef = useRef<Map<string, { locationId: string; quantity: number }[]>>(new Map())
  const categoriesRef = useRef<{ id: string; name: string }[]>([])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('is:theme', theme) } catch { /* ignore */ }
    const m = document.getElementById('theme-color')
    if (m) m.setAttribute('content', theme === 'dark' ? '#101315' : '#F7F1E6')
  }, [theme])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 3400)
    return () => clearTimeout(t)
  }, [toast])

  const showToast = (m: string) => setToast(m)
  const fail = (e: unknown, fallback: string): boolean => {
    showToast(e instanceof ApiError ? e.message : fallback)
    return false
  }

  async function loadAll(): Promise<void> {
    const [org, cats, prodRes, invRes, locs, custRes, supRes, saleRes, purchRes, dashboard, expenseRes] = await Promise.all([
      api.get('/api/v1/auth/organization'),
      api.get('/api/v1/categories'),
      api.get('/api/v1/products?limit=200'),
      api.get('/api/v1/inventory'),
      api.get('/api/v1/stock-locations'),
      api.get('/api/v1/customers?limit=200'),
      api.get('/api/v1/suppliers?limit=200'),
      api.get('/api/v1/sales?limit=200'),
      api.get('/api/v1/purchases?limit=200'),
      api.get(`/api/v1/dashboard?today_date=${localToday()}`),
      api.get('/api/v1/expenses?limit=200'),
    ])
    setBusinessState({ name: org.name ?? '', type: org.business_type ?? '', country: org.country ?? '', currency: org.currency ?? '' })
    setAccountingSummary({ todaySales: dec(dashboard.daily_sales), grossRevenue: dec(dashboard.total_gross_revenue), totalRevenue: dec(dashboard.total_revenue), totalRefunds: dec(dashboard.total_refunds), totalCogs: dec(dashboard.total_cogs), totalPurchases: dec(dashboard.total_purchases), totalExpenses: dec(dashboard.total_expenses), netProfit: dec(dashboard.net_profit), stockValuation: dec(dashboard.inventory_valuation) })
    setExpenses((expenseRes?.items ?? []).map((e: any) => ({ id: e.id, date: isoDate(e.incurred_on), createdAt: e.created_at, description: e.description, category: e.category, amount: dec(e.amount) })))
    const catList: { id: string; name: string }[] = Array.isArray(cats) ? cats : []
    categoriesRef.current = catList
    const catName = new Map(catList.map(c => [c.id, c.name]))
    const locList: StockLocation[] = Array.isArray(locs) ? locs : []
    setLocations(locList); locationsRef.current = locList

    const qtyByProduct = new Map<string, number>()
    for (const row of invRes?.items ?? []) qtyByProduct.set(row.product_id, (qtyByProduct.get(row.product_id) ?? 0) + dec(row.quantity))
    const stockByProduct = new Map<string, { locationId: string; quantity: number }[]>()
    for (const row of invRes?.items ?? []) {
      const entries = stockByProduct.get(row.product_id) ?? []
      entries.push({ locationId: row.location_id, quantity: dec(row.quantity) })
      stockByProduct.set(row.product_id, entries)
    }
    stockByProductRef.current = stockByProduct

    const prodList: Product[] = (prodRes?.items ?? []).map((p: any) => ({
      id: p.id, name: p.name, sku: p.sku,
      category: (p.category_id && catName.get(p.category_id)) || 'Other',
      qty: qtyByProduct.get(p.id) ?? 0, unit: 'pcs',
      cost: dec(p.purchase_price), price: dec(p.selling_price), threshold: dec(p.minimum_stock),
      supplier: '', categoryId: p.category_id ?? null,
    }))
    setProducts(prodList)

    const custListRaw: any[] = custRes?.items ?? []
    const supListRaw: any[] = supRes?.items ?? []
    const custName = new Map(custListRaw.map(c => [c.id, c.name]))
    const supName = new Map(supListRaw.map(s => [s.id, s.name]))

    // Sale/purchase detail (lines + payments) drives statuses, balances and the ledger.
    async function details<T>(rows: any[], path: (id: string) => string): Promise<T[]> {
      const out: T[] = new Array(rows.length)
      let i = 0
      async function worker() {
        while (i < rows.length) { const idx = i++; out[idx] = await api.get(path(rows[idx].id)).catch(() => rows[idx]) }
      }
      await Promise.all(Array.from({ length: Math.min(8, rows.length) }, worker))
      return out
    }
    const saleDetails: any[] = await details(saleRes?.items ?? [], id => `/api/v1/sales/${id}`)
    const purchDetails: any[] = await details(purchRes?.items ?? [], id => `/api/v1/purchases/${id}`)

    const saleList: Sale[] = saleDetails.map((s: any) => {
      const total = dec(s.total)
      const paid = (s.payments ?? []).filter((p: any) => p.payment_type === 'payment' || p.payment_type == null)
        .reduce((a: number, p: any) => a + dec(p.amount), 0)
      const status: Sale['status'] = s.status === 'cancelled' ? 'Cancelled' : total > 0 && paid >= total ? 'Paid' : paid > 0 ? 'Partial' : 'Pending'
      const items = (s.items ?? []).reduce((a: number, it: any) => a + dec(it.quantity), 0)
      return {
        id: s.id, date: isoDate(s.sale_date ?? s.created_at), createdAt: s.created_at, reference: s.reference ?? undefined,
        customer: s.customer_name || (s.customer_id ? custName.get(s.customer_id) : undefined) || 'Walk-in',
        customerId: s.customer_id ?? undefined,
        items, amount: total, paid, status,
        method: (s.payments ?? [])[0]?.method || (paid > 0 ? 'Payment' : 'Credit'),
        payments: (s.payments ?? []).map((payment: any) => ({ amount: dec(payment.amount), method: payment.method, createdAt: payment.created_at, type: payment.payment_type ?? 'payment' })),
        cogs: (s.items ?? []).reduce((a: number, it: any) => a + dec(it.quantity) * dec(it.unit_cost), 0),
      }
    })
    setSales(saleList)

    const purchList: Purchase[] = purchDetails.map((p: any) => ({
      id: p.id, date: isoDate(p.created_at), reference: p.reference ?? undefined,
      supplier: supName.get(p.supplier_id) ?? 'Supplier', supplierId: p.supplier_id ?? undefined,
      items: (p.items ?? []).reduce((a: number, it: any) => a + dec(it.quantity), 0),
      amount: dec(p.total),
      // The purchases API reports fulfilment, not payment: ordered -> Pending,
      // partially received -> Partial, fully received -> Paid.
      status: p.status === 'received' ? 'Paid' : p.status === 'partially_received' ? 'Partial' : 'Pending',
      paid: (p.payments ?? []).filter((payment: any) => payment.payment_type === 'payment' || payment.payment_type == null).reduce((sum: number, payment: any) => sum + dec(payment.amount), 0),
    }))
    setPurchases(purchList)

    setCustomers(custListRaw.map((c: any) => {
      const mine = saleList.filter(s => s.customerId === c.id || (!s.customerId && s.customer === c.name))
      return {
        id: c.id, name: c.name, email: c.email ?? '', phone: c.phone ?? '', location: c.address ?? '',
        spent: mine.reduce((a, s) => a + s.amount, 0),
        orders: mine.length,
        balance: mine.reduce((a, s) => a + Math.max(0, s.amount - (s.paid ?? 0)), 0),
      }
    }))
    setSuppliers(supListRaw.map((s: any) => {
      const mine = purchList.filter(p => p.supplierId === s.id)
      const firstYear = mine.length ? Math.min(...mine.map(p => Number(p.date.slice(0, 4)) || new Date().getFullYear())) : ''
      return {
        id: s.id, name: s.name, contact: s.contact_name ?? '', email: s.email ?? '', phone: s.phone ?? '',
        // No purchase-payment ledger endpoint: balance = value of orders not yet fully received.
        balance: mine.filter(p => p.status !== 'Paid').reduce((a, p) => a + p.amount, 0),
        orders: mine.length, since: firstYear ? String(firstYear) : '',
      }
    }))

    const ledger: Tx[] = [
      ...saleList.map(s => ({ id: `tx-${s.id}`, date: s.date, desc: `Sale ${s.reference ?? s.id.slice(0, 8)} — ${s.customer}`, account: 'Sales revenue', type: 'Income' as const, amount: s.amount, status: (s.paid ?? 0) >= s.amount && s.amount > 0 ? 'Cleared' : (s.paid ?? 0) > 0 ? 'Partial' : 'Pending', saleId: s.id })),
      ...purchList.map(p => ({ id: `tx-${p.id}`, date: p.date, desc: `Purchase ${p.reference ?? p.id.slice(0, 8)} — ${p.supplier}`, account: 'Inventory purchases', type: 'Expense' as const, amount: p.amount, status: p.status === 'Paid' ? 'Cleared' : p.status })),
      ...(expenseRes?.items ?? []).map((e: any) => ({ id: `expense-${e.id}`, date: isoDate(e.incurred_on), desc: e.description, account: e.category, type: 'Expense' as const, amount: dec(e.amount), status: 'Recorded' })),
    ].sort((a, b) => b.date.localeCompare(a.date))
    setTxs(ledger)
  }

  async function enterWorkspace(user: any): Promise<void> {
    setUserName(user.full_name ?? '')
    setEmail(user.email ?? '')
    setRoleState(mapRole(user.role ?? ''))
    setSignedIn(true)
    setDataReady(false)
    try { await loadAll() } catch (e) { showToast(e instanceof ApiError ? e.message : 'Signed in, but workspace data could not be loaded.') }
    setDataReady(true)
  }

  // Restore a session on load via the httpOnly refresh cookie (access token is memory-only).
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        if (await refreshSession()) {
          const me = await api.get('/api/v1/auth/me')
          if (!cancelled) await enterWorkspace(me)
        }
      } catch { /* no live session — the login screen will handle it */ }
      if (!cancelled) setAuthReady(true)
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const startRegistration = (fullName: string, em: string, password: string) => {
    regDraft.current = { fullName, email: em, password }
    setHasRegDraft(true)
  }

  const register = async (b: Business): Promise<boolean> => {
    const draft = regDraft.current
    if (!draft) { showToast('Please complete Step 1 first.'); return false }
    try {
      const data = await api.post('/api/v1/auth/register', {
        organization_name: b.name.trim(), business_type: b.type, country: b.country,
        currency: (b.currency || 'TZS').toUpperCase().slice(0, 3),
        full_name: draft.fullName, email: draft.email, password: draft.password,
      })
      regDraft.current = null; setHasRegDraft(false)
      setAccessToken(data.access_token)
      await enterWorkspace(data.user)
      return true
    } catch (e) { return fail(e, 'Registration failed. Please try again.') }
  }

  const login = async (identifier: string, password: string): Promise<boolean> => {
    try {
      const data = await api.post('/api/v1/auth/login', { identifier: identifier.trim(), password })
      setAccessToken(data.access_token)
      await enterWorkspace(data.user)
      return true
    } catch (e) { return fail(e, 'Sign-in failed. Please try again.') }
  }

  const signOut = () => {
    setSignedIn(false); setDataReady(false)
    setProducts([]); setSales([]); setPurchases([]); setCustomers([]); setSuppliers([]); setTxs([]); setLocations([]); setExpenses([]); setAccountingSummary({ todaySales: 0, grossRevenue: 0, totalRevenue: 0, totalRefunds: 0, totalCogs: 0, totalPurchases: 0, totalExpenses: 0, netProfit: 0, stockValuation: 0 })
    setBusinessState({ name: '', type: '', country: '', currency: '' })
    setUserName(''); setEmail('')
    void api.post('/api/v1/auth/logout').catch(() => undefined).finally(() => setAccessToken(null))
    setAccessToken(null)
  }

  const defaultLocationId = (): string | null => locationsRef.current[0]?.id ?? null

  async function resolveCategory(name: string): Promise<string | null> {
    if (!name || name === 'Other') return null
    const found = categoriesRef.current.find(c => c.name === name)
    if (found) return found.id
    try {
      const created = await api.post('/api/v1/categories', { name })
      categoriesRef.current = [...categoriesRef.current, created]
      return created.id
    } catch { return null }
  }

  const reload = async (): Promise<boolean> => {
    try { await loadAll(); return true } catch (e) { return fail(e, 'Saved, but refreshing the workspace failed.') }
  }

  const addProduct = async (p: Product): Promise<boolean> => {
    try {
      const created = await api.post('/api/v1/products', {
        name: p.name.trim(), sku: p.sku.trim(), category_id: await resolveCategory(p.category),
        purchase_price: String(p.cost), selling_price: String(p.price), minimum_stock: String(p.threshold),
      })
      if (p.qty > 0) {
        const loc = defaultLocationId()
        if (!loc) { showToast('Product created, but no stock location exists yet to hold its opening quantity.'); await reload(); return false }
        await api.post('/api/v1/inventory/adjustments', { product_id: created.id, location_id: loc, quantity_delta: String(p.qty), note: 'Opening stock' })
      }
      return reload()
    } catch (e) { return fail(e, 'Could not add the product.') }
  }

  const updateProduct = async (p: Product): Promise<boolean> => {
    try {
      await api.patch(`/api/v1/products/${p.id}`, {
        name: p.name.trim(), sku: p.sku.trim(), category_id: await resolveCategory(p.category),
        purchase_price: String(p.cost), selling_price: String(p.price), minimum_stock: String(p.threshold),
      })
      const current = products.find(x => x.id === p.id)
      const delta = p.qty - (current?.qty ?? p.qty)
      if (delta !== 0) {
        const loc = defaultLocationId()
        if (!loc) { showToast('Product updated, but no stock location exists for the quantity change.'); return reload() }
        await api.post('/api/v1/inventory/adjustments', { product_id: p.id, location_id: loc, quantity_delta: String(delta), note: 'Stock adjustment from product edit' })
      }
      return reload()
    } catch (e) { return fail(e, 'Could not update the product.') }
  }

  const deleteProduct = async (id: string): Promise<boolean> => {
    try { await api.delete(`/api/v1/products/${id}`); return reload() } catch (e) { return fail(e, 'Could not delete the product.') }
  }

  const addSale = async (s: Sale, productId?: string, qty?: number): Promise<boolean> => {
    try {
      if (!productId) { showToast('Select a product first.'); return false }
      const remaining = qty ?? s.items
      const stock = stockByProductRef.current.get(productId) ?? []
      const lines: { product_id: string; location_id: string; quantity: string }[] = []
      let need = remaining
      for (const entry of stock) {
        const take = Math.min(need, entry.quantity)
        if (take > 0) lines.push({ product_id: productId, location_id: entry.locationId, quantity: String(take) })
        need -= take
        if (need <= 0) break
      }
      if (need > 0) { showToast('Available stock changed. Refresh and try again.'); return false }
      const customer = customers.find(c => c.name.trim().toLocaleLowerCase() === s.customer.trim().toLocaleLowerCase())
      const payAmount = s.paid ?? (s.status === 'Paid' ? s.amount : s.status === 'Partial' ? Math.round(s.amount / 2 * 100) / 100 : 0)
      await api.post('/api/v1/sales', {
        sale_date: s.date,
        customer_id: customer?.id ?? null, customer_name: s.customer.trim() || null,
        payment_amount: String(payAmount), payment_method: payAmount > 0 ? (s.method === 'Credit' ? 'Cash' : s.method) : null,
        idempotency_key: newIdempotencyKey(),
        items: lines,
      })
      return reload()
    } catch (e) { return fail(e, 'Could not record the sale.') }
  }

  const updateSale = async (s: Sale, paymentAmount?: number): Promise<boolean> => {
    try {
      const balance = Math.max(0, Math.round((s.amount - (s.paid ?? 0)) * 100) / 100)
      const amount = paymentAmount ?? (s.status === 'Paid' ? balance : s.status === 'Partial' ? Math.round(balance / 2 * 100) / 100 : 0)
      if (amount < 0 || amount > balance) { showToast(`Payment must be between 0 and ${balance.toFixed(2)}.`); return false }
      if (amount > 0) {
        await api.post(`/api/v1/sales/${s.id}/payments`, { amount: String(amount), method: s.method === 'Credit' ? 'Cash' : s.method })
      }
      return reload()
    } catch (e) { return fail(e, 'Could not update the sale payment.') }
  }

  const addPurchase = async (p: Purchase, productId?: string, qty?: number): Promise<boolean> => {
    try {
      const supplier = suppliers.find(x => x.name.trim().toLocaleLowerCase() === p.supplier.trim().toLocaleLowerCase())
      const product = products.find(x => x.id === productId)
      const loc = defaultLocationId()
      if (!p.supplier.trim() || !product || !loc || !qty) { showToast('Enter a supplier, product and quantity.'); return false }
      const created = await api.post('/api/v1/purchases', {
        supplier_id: supplier?.id ?? null, supplier_name: p.supplier.trim(),
        items: [{ product_id: product.id, quantity: String(qty), unit_cost: String(product.cost) }],
      })
      const detail = await api.get(`/api/v1/purchases/${created.id}`)
      const line = detail.items?.[0]
      if (!line) { showToast('Purchase created, but its lines could not be loaded to receive stock.'); return reload() }
      await api.post(`/api/v1/purchases/${created.id}/receive`, { items: [{ purchase_item_id: line.id, quantity: String(qty), location_id: loc }] })
      const payAmount = p.paid ?? (p.status === 'Paid' ? p.amount : p.status === 'Partial' ? Math.round(p.amount / 2 * 100) / 100 : 0)
      if (payAmount > 0) {
        await api.post(`/api/v1/purchases/${created.id}/payments`, { amount: String(payAmount), method: 'Bank transfer' })
      }
      return reload()
    } catch (e) { showToast(e instanceof ApiError ? e.message : 'Could not record the purchase.'); await reload().catch(() => undefined); return false }
  }

  const addCustomer = async (c: Customer): Promise<boolean> => {
    try {
      await api.post('/api/v1/customers', { name: c.name.trim(), email: c.email.trim() || null, phone: c.phone.trim() || null, address: c.location.trim() || null })
      return reload()
    } catch (e) { return fail(e, 'Could not add the customer.') }
  }

  const addSupplier = async (s: Supplier): Promise<boolean> => {
    try {
      await api.post('/api/v1/suppliers', { name: s.name.trim(), contact_name: s.contact.trim() || null, email: s.email.trim() || null, phone: s.phone.trim() || null })
      return reload()
    } catch (e) { return fail(e, 'Could not add the supplier.') }
  }

  const addExpense = async (e: Omit<Expense, 'id'>): Promise<boolean> => {
    try {
      await api.post('/api/v1/expenses', { description: e.description.trim(), category: e.category.trim(), amount: String(e.amount), incurred_on: e.date })
      return reload()
    } catch (err) { return fail(err, 'Could not record the expense.') }
  }

  const setBusiness = async (b: Business): Promise<boolean> => {
    try {
      const org = await api.patch('/api/v1/settings/organization', {
        name: b.name.trim(), business_type: b.type, country: b.country, currency: (b.currency || 'TZS').toUpperCase().slice(0, 3),
      })
      setBusinessState({ name: org.name ?? b.name, type: org.business_type ?? b.type, country: org.country ?? b.country, currency: org.currency ?? b.currency })
      return true
    } catch (e) { return fail(e, 'Could not update the business profile.') }
  }

  const value: AppState = useMemo(() => ({
    theme, toggleTheme: () => setTheme(t => t === 'light' ? 'dark' : 'light'),
    userName, email, business, role,
    products, sales, purchases, customers, suppliers, txs, locations, expenses, accountingSummary,
    signedIn, authReady, dataReady, hasRegDraft,
    startRegistration, register, login,
    setBusiness, setRole: setRoleState,
    addProduct, updateProduct, deleteProduct, addSale, updateSale, addPurchase, addCustomer, addSupplier, addExpense,
    signOut, toast, showToast,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [theme, userName, email, business, role, products, sales, purchases, customers, suppliers, txs, locations, expenses, accountingSummary, signedIn, authReady, dataReady, hasRegDraft, toast])

  return <AppCtx.Provider value={value}>{children}
    {toast && <div role="status" className="toast">{toast}</div>}
  </AppCtx.Provider>
}

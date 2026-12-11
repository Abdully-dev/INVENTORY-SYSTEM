import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Product, Business } from '../lib/types'
import type { Sale, Purchase, Customer, Supplier, Tx } from '../lib/types'
import { seedProducts, seedSales, seedPurchases, seedCustomers, seedSuppliers, seedTx } from '../lib/data'
import { AppCtx, type AppState, type Theme } from './app-context'
const load = <T,>(k:string, d:T):T => { try { const v = localStorage.getItem('is:'+k); return v ? JSON.parse(v) as T : d } catch { return d } }
const save = (k:string,v:unknown) => { try { localStorage.setItem('is:'+k, JSON.stringify(v)) } catch {} }
// A sale is settled only when fully Paid and not on Credit; anything else is still owed by the customer.
const outstandingOf = (s: Sale) => (s.status === 'Paid' && s.method !== 'Credit') ? 0 : s.amount
const matchCustomer = (name: string, list: Customer[]): Customer | undefined => {
  const norm = (v: string) => v.trim().toLowerCase().replace(/\./g, '')
  return list.find(c => norm(c.name) === norm(name)) ?? list.find(c => {
    const n = norm(name).split(/\s+/), cp = norm(c.name).split(/\s+/)
    return !!n[0] && n[0] === cp[0] && !!n[1] && !!cp[1] && n[1][0] === cp[1][0]
  })
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => load('theme','light'))
  const [userName, setUserName] = useState(() => load('user','Aalena Bietronks'))
  const [email, setEmail] = useState(() => load('email','hello@inventory.studio'))
  const [business, setBusinessState] = useState<Business>(() => load('biz',{ name:'Kalima Electronics', type:'Electronics', country:'Tanzania', currency:'TSh' }))
  const [role, setRole] = useState(() => load('role','Owner'))
  const [signedIn, setSignedIn] = useState(() => load('signedIn', false))
  const [products, setProducts] = useState<Product[]>(seedProducts)
  const [sales, setSales] = useState<Sale[]>(seedSales)
  const [purchases, setPurchases] = useState<Purchase[]>(seedPurchases)
  const [customers, setCustomers] = useState<Customer[]>(seedCustomers)
  const [suppliers, setSuppliers] = useState<Supplier[]>(seedSuppliers)
  const [txs, setTxs] = useState<Tx[]>(seedTx)
  const [toast, setToast] = useState('')

  useEffect(()=>{ document.documentElement.dataset.theme = theme; save('theme',theme); const m=document.getElementById('theme-color'); if(m) m.setAttribute('content', theme==='dark' ? '#101315' : '#F7F1E6') },[theme])
  useEffect(()=>{ if(!toast) return; const t=setTimeout(()=>setToast(''),3400); return ()=>clearTimeout(t) },[toast])

  const showToast = (m:string)=>setToast(m)
  const setBusiness = (b:Business)=>{ setBusinessState(b); save('biz',b) }
  const setRoleFn = (r:string)=>{ setRole(r); save('role',r) }
  const completeSignIn = (n?:string,e?:string)=>{ if(n){setUserName(n);save('user',n)} if(e){setEmail(e);save('email',e)} setSignedIn(true); save('signedIn',true) }
  const signOut = ()=>{ setSignedIn(false); save('signedIn',false) }

  const value: AppState = useMemo(()=>({
    theme, toggleTheme:()=>setTheme(t=>t==='dark'?'light':'dark'),
    userName, email, business, role, products, sales, purchases, customers, suppliers, txs, signedIn,
    setDraft:(n,e)=>{ setUserName(n); setEmail(e); save('user',n); save('email',e) },
    completeSignIn, setBusiness, setRole:setRoleFn,
    addProduct:p=>setProducts(v=>[p,...v]),
    updateProduct:p=>setProducts(v=>v.map(x=>x.id===p.id?p:x)),
    deleteProduct:id=>setProducts(v=>v.filter(x=>x.id!==id)),
    addSale:(s,pid,qty)=>{ setSales(v=>[s,...v]); if(pid&&qty) setProducts(v=>v.map(p=>p.id===pid?{...p,qty:Math.max(0,p.qty-qty)}:p)); setTxs(v=>[{id:'t'+Date.now(),date:s.date,desc:`Sale ${s.id.toUpperCase()} — ${s.customer}`,account:'Sales revenue',type:'Income',amount:s.amount,status:outstandingOf(s)===0?'Cleared':s.status},...v]); setCustomers(v=>v.map(c=>c.name===s.customer?{...c,spent:c.spent+s.amount,orders:c.orders+1,balance:Math.max(0,c.balance+outstandingOf(s))}:c)) },
    updateSale:(next0)=>{ const prev=sales.find(x=>x.id===next0.id); if(!prev) return
      // Settling a credit sale (marked Paid) transforms it into a cash sale.
      const next = (next0.status==='Paid' && next0.method==='Credit') ? { ...next0, method:'Cash' } : next0
      setSales(v=>v.map(x=>x.id===next.id?next:x))
      const wasOutstanding=outstandingOf(prev), nowOutstanding=outstandingOf(next)
      if(wasOutstanding!==nowOutstanding){ const cust=matchCustomer(prev.customer,customers); if(cust) setCustomers(v=>v.map(c=>c.id===cust.id?{...c,balance:Math.max(0,c.balance+(nowOutstanding-wasOutstanding))}:c)) }
      // Keep the sale's accounting transaction in sync (income already recorded at sale time — never double-count it).
      setTxs(v=>v.map(t=>{ const custName=matchCustomer(prev.customer,customers)?.name; const bySaleId=t.desc.includes(`Sale ${next.id.toUpperCase()}`); const bySeed=!!custName && t.type==='Income' && t.amount===prev.amount && t.desc.includes(custName); return (bySaleId||bySeed) ? { ...t, date:next.date, status:nowOutstanding===0?'Cleared':next.status } : t })) },
    addPurchase:(p,pid,qty)=>{ setPurchases(v=>[p,...v]); if(pid&&qty) setProducts(v=>v.map(x=>x.id===pid?{...x,qty:x.qty+qty}:x)); setTxs(v=>[{id:'t'+Date.now(),date:p.date,desc:`Purchase ${p.id.toUpperCase()} — ${p.supplier}`,account:'Inventory',type:'Expense',amount:p.amount,status:'Cleared'},...v]) },
    addCustomer:c=>setCustomers(v=>[c,...v]), addSupplier:s=>setSuppliers(v=>[s,...v]),
    signOut, toast, showToast,
  }),[theme,userName,email,business,role,products,sales,purchases,customers,suppliers,txs,signedIn,toast])

  return <AppCtx.Provider value={value}>{children}
    {toast && <div role="status" className="toast">{toast}</div>}
  </AppCtx.Provider>
}

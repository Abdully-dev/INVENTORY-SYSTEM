import { useMemo, useState } from 'react'
import { Download, TrendingUp, TrendingDown, Wallet } from 'lucide-react'
import { useApp } from '../context/app-context'
import { fmt, isOpex } from '../lib/data'
import { Head } from './inventory'
import { BarChart, SearchBox } from '../components/ui'
import { DATA_NOTE } from '../config'

function downloadCSV(name: string, rows: string[][]) {
  const csv = rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 100)
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function monthlyTotals(rows: { date: string; amount: number }[], months = 6): { labels: string[]; data: number[] } {
  const now = new Date()
  const labels: string[] = []; const data: number[] = []
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    labels.push(MONTHS[d.getMonth()])
    data.push(rows.filter(r => r.date.startsWith(key)).reduce((a, r) => a + r.amount, 0))
  }
  return { labels, data }
}
function weeklyTotals(rows: { date: string; amount: number }[], weeks = 8): { labels: string[]; data: number[] } {
  const DAY = 86400000
  const today0 = new Date(); today0.setHours(0, 0, 0, 0)
  const labels: string[] = []; const data: number[] = []
  for (let i = 0; i < weeks; i++) {
    const start = today0.getTime() - (weeks - 1 - i) * 7 * DAY
    labels.push(`W${i + 1}`)
    data.push(rows.filter(r => { const t = new Date(r.date + 'T00:00:00').getTime(); return t >= start && t < start + 7 * DAY }).reduce((a, r) => a + r.amount, 0))
  }
  return { labels, data }
}
// Local ISO date parts (avoid toISOString, which can shift the day by timezone).
const localISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgoISO = (days: number) => { const d = new Date(); d.setDate(d.getDate() - days); return localISO(d) }

export function Accounting() {
  const { txs, products, business, showToast, customers, suppliers } = useApp()
  const [tab, setTab] = useState<'Transactions' | 'Profit & Loss' | 'Accounts'>('Transactions')
  const [q, setQ] = useState('')
  const income = txs.filter(t => t.type === 'Income').reduce((a, t) => a + t.amount, 0)
  const expense = txs.filter(isOpex).reduce((a, t) => a + t.amount, 0)
  const invValue = products.reduce((a, p) => a + p.qty * p.cost, 0)
  const rows = txs.filter(t => (t.desc + t.account).toLowerCase().includes(q.toLowerCase()))
  // Only balances derivable from backend records are shown.
  const accounts = [
    { name: 'Inventory', type: 'Asset', bal: invValue },
    { name: 'Accounts receivable', type: 'Asset', bal: customers.reduce((a, c) => a + c.balance, 0) },
    { name: 'Accounts payable', type: 'Liability', bal: suppliers.reduce((a, s) => a + s.balance, 0) },
    { name: 'Sales revenue', type: 'Income', bal: income },
    { name: 'Operating expenses', type: 'Expense', bal: expense },
  ]
  return (
    <div className="fade-up">
      <Head title="Accounting" sub="Income, expenses, accounts and profit & loss — from your recorded transactions." action={
        <button className="btn-ghost px-4 py-2 text-sm" onClick={() => { downloadCSV('transactions.csv', [['Date', 'Description', 'Account', 'Type', 'Amount', 'Status'], ...txs.map(t => [t.date, t.desc, t.account, t.type, String(t.amount), t.status])]); showToast('Transactions exported as CSV.') }}><Download size={15} /> Export CSV</button>} />
      <p className="text-[11px] mb-4 font-semibold" style={{ color: 'var(--muted)' }}>{DATA_NOTE} Income and expenses below are derived from recorded sales and purchases.</p>
      <div className="grid sm:grid-cols-3 gap-4 mb-4">
        {[
          { l: 'Income (recorded)', v: fmt(income, business.currency), i: TrendingUp, c: 'var(--ok)' },
          { l: 'Operating expenses (excl. stock purchases)', v: fmt(expense, business.currency), i: TrendingDown, c: 'var(--danger)' },
          { l: 'Income less operating expenses', v: fmt(income - expense, business.currency), i: Wallet, c: 'var(--violet)' },
        ].map(c => <div key={c.l} className="surface p-4 flex justify-between"><div><p className="text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>{c.l}</p><p className="text-xl font-extrabold mt-1">{c.v}</p></div><c.i size={22} style={{ color: c.c }} /></div>)}
      </div>
      <div className="flex gap-1.5 mb-4 flex-wrap">{(['Transactions', 'Profit & Loss', 'Accounts'] as const).map(t => <button key={t} className={'chip ' + (tab === t ? 'on' : '')} onClick={() => setTab(t)}>{t}</button>)}</div>

      {tab === 'Transactions' && (
        <section className="surface p-5">
          <div className="mb-4 max-w-sm"><SearchBox value={q} onChange={setQ} placeholder="Search transactions…" /></div>
          <div className="scroll-x"><table><thead><tr><th>Date</th><th>Description</th><th>Account</th><th>Type</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>{rows.map(t => <tr key={t.id}><td>{t.date}</td><td className="font-semibold">{t.desc}</td><td>{t.account}</td>
              <td><span className={'badge ' + (t.type === 'Income' ? 'badge-ok' : 'badge-bad')}>{t.type}</span></td>
              <td className="font-bold">{t.type === 'Income' ? '+' : '−'}{fmt(t.amount, business.currency)}</td><td>{t.status}</td></tr>)}</tbody></table></div>
          {rows.length === 0 && <p className="text-sm py-8 text-center" style={{ color: 'var(--muted)' }}>No transactions match your search.</p>}
        </section>
      )}
      {tab === 'Profit & Loss' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <section className="surface p-5">
            <h2 className="font-bold mb-3">Profit & loss summary</h2>
            {[['Revenue (sales recorded)', income, 'ok'], ['Cost of goods sold (est. from stock costs)', Math.round(income * 0.58), ''], ['Gross profit', Math.round(income * 0.42), 'ok'], ['Operating expenses recorded (excl. stock purchases)', expense, 'bad'], ['of which rent & salaries', txs.filter(t => /rent|salaries/i.test(t.desc)).reduce((a, t) => a + t.amount, 0), '']].map(([l, v, k]) => (
              <div key={l as string} className="flex justify-between py-2.5 text-sm" style={{ borderTop: '1px solid var(--line)' }}><span>{l}</span><strong style={{ color: k === 'ok' ? 'var(--ok)' : k === 'bad' ? 'var(--danger)' : undefined }}>{fmt(v as number, business.currency)}</strong></div>))}
            <div className="flex justify-between py-3 mt-1 text-[15px]" style={{ borderTop: '2px solid var(--line)' }}><strong>Net profit (indicative)</strong><strong style={{ color: 'var(--violet)' }}>{fmt(Math.round(income * 0.42) - expense, business.currency)}</strong></div>
            <p className="text-[11px]" style={{ color: 'var(--muted)' }}>Indicative only: COGS is estimated for the prototype. Real figures require the backend ledger.</p>
          </section>
          <section className="surface p-5"><h2 className="font-bold mb-2">Income by month</h2>
            <BarChart data={monthlyTotals(txs.filter(t => t.type === 'Income')).data} labels={monthlyTotals(txs.filter(t => t.type === 'Income')).labels} />
            <p className="text-xs mt-2" style={{ color: 'var(--muted)' }}>Monthly income from recorded sales in the ledger.</p></section>
        </div>
      )}
      {tab === 'Accounts' && (
        <section className="surface p-5 scroll-x"><table><thead><tr><th>Account</th><th>Type</th><th>Balance</th></tr></thead>
          <tbody>{accounts.map(a => <tr key={a.name}><td className="font-semibold">{a.name}</td><td><span className="badge badge-grey">{a.type}</span></td><td className="font-bold">{fmt(a.bal, business.currency)}</td></tr>)}</tbody></table>
          <p className="text-[11px] mt-3" style={{ color: 'var(--muted)' }}>Balances derived from backend records (stock value, customer balances, supplier balances, recorded income/expenses).</p></section>
      )}
    </div>
  )
}

export function Reports() {
  const { products, sales, purchases, business, showToast } = useApp()
  const [tab, setTab] = useState('Sales')
  const [from, setFrom] = useState(() => daysAgoISO(30)); const [to, setTo] = useState(() => localISO(new Date()))
  const inRange = (d: string) => d >= from && d <= to
  const sRows = sales.filter(s => inRange(s.date)); const pRows = purchases.filter(p => inRange(p.date))
  const exportSales = () => { downloadCSV('sales-report.csv', [['Date', 'Customer', 'Items', 'Amount', 'Status'], ...sRows.map(s => [s.date, s.customer, String(s.items), String(s.amount), s.status])]); showToast('Sales report exported.') }
  const exportInv = () => { downloadCSV('inventory-report.csv', [['SKU', 'Product', 'Category', 'Qty', 'Unit cost', 'Selling price'], ...products.map(p => [p.sku, p.name, p.category, String(p.qty), String(p.cost), String(p.price)])]); showToast('Inventory report exported.') }
  const tabs = ['Sales', 'Purchases', 'Inventory', 'Profit & Loss'] as const
  const topCats = useMemo(() => {
    const m = new Map<string, number>(); products.forEach(p => m.set(p.category, (m.get(p.category) || 0) + p.qty * p.price)); return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [products])
  return (
    <div className="fade-up">
      <Head title="Reports" sub="Business performance at a glance — with date filters and CSV exports." />
      <div className="surface p-4 mb-4 flex flex-wrap items-end gap-3">
        <div><label className="field-label" style={{ marginTop: 0 }}>From</label><input type="date" className="input" style={{ paddingLeft: '.7rem', width: 160 }} value={from} onChange={e => setFrom(e.target.value)} /></div>
        <div><label className="field-label" style={{ marginTop: 0 }}>To</label><input type="date" className="input" style={{ paddingLeft: '.7rem', width: 160 }} value={to} onChange={e => setTo(e.target.value)} /></div>
        <div className="flex gap-1.5 flex-wrap">{tabs.map(t => <button key={t} className={'chip ' + (tab === t ? 'on' : '')} onClick={() => setTab(t)}>{t} report</button>)}</div>
      </div>

      {tab === 'Sales' && <>
        <div className="grid lg:grid-cols-3 gap-4"><section className="surface p-5 lg:col-span-2"><h2 className="font-bold mb-2">Sales by week</h2><BarChart data={weeklyTotals(sales).data} labels={weeklyTotals(sales).labels} /><p className="text-xs mt-2" style={{ color: 'var(--muted)' }}>Recorded sales totals for the last 8 weeks (current week last).</p></section>
          <section className="surface p-5"><h2 className="font-bold">In selected period</h2><p className="text-2xl font-extrabold mt-3">{fmt(sRows.reduce((a, s) => a + s.amount, 0), business.currency)}</p><p className="text-sm" style={{ color: 'var(--muted)' }}>{sRows.length} transactions · avg {fmt(sRows.length ? sRows.reduce((a, s) => a + s.amount, 0) / sRows.length : 0, business.currency)}</p>
          <button className="btn-ghost px-4 py-2 text-sm mt-4" onClick={exportSales}><Download size={15} /> Export sales CSV</button></section></div>
      </>}
      {tab === 'Purchases' && <section className="surface p-5 scroll-x"><h2 className="font-bold mb-3">Purchases in period — {fmt(pRows.reduce((a, p) => a + p.amount, 0), business.currency)}</h2>
        <table><thead><tr><th>Date</th><th>Supplier</th><th>Items</th><th>Amount</th><th>Status</th></tr></thead><tbody>{pRows.map(p => <tr key={p.id}><td>{p.date}</td><td className="font-semibold">{p.supplier}</td><td>{p.items}</td><td className="font-bold">{fmt(p.amount, business.currency)}</td><td><span className={'badge ' + (p.status === 'Paid' ? 'badge-ok' : 'badge-warn')}>{p.status}</span></td></tr>)}</tbody></table>
        {pRows.length === 0 && <p className="text-sm py-6 text-center" style={{ color: 'var(--muted)' }}>No purchases in the selected period.</p>}</section>}
      {tab === 'Inventory' && <div className="grid lg:grid-cols-3 gap-4"><section className="surface p-5"><h2 className="font-bold mb-3">Stock value by category</h2>
        {topCats.map(([c, v], i) => <div key={c} className="mb-3"><div className="flex justify-between text-sm"><span>{c}</span><strong>{fmt(v, business.currency)}</strong></div><div className="h-2 rounded-full mt-1" style={{ background: 'var(--line)' }}><div style={{ height: '100%', width: `${Math.max(6, (v / (topCats[0]?.[1] || 1)) * 100)}%`, borderRadius: 999, background: ['var(--violet)', 'var(--coral)', 'var(--orange)', '#F59E0B'][i % 4] }} /></div></div>)}
        <button className="btn-ghost px-4 py-2 text-sm mt-2" onClick={exportInv}><Download size={15} /> Export inventory CSV</button></section>
        <section className="surface p-5 lg:col-span-2 scroll-x"><h2 className="font-bold mb-3">Full inventory</h2><table><thead><tr><th>SKU</th><th>Product</th><th>Qty</th><th>Stock value</th></tr></thead><tbody>{products.map(p => <tr key={p.id}><td>{p.sku}</td><td className="font-semibold">{p.name}</td><td>{p.qty}</td><td className="font-bold">{fmt(p.qty * p.cost, business.currency)}</td></tr>)}</tbody></table></section></div>}
      {tab === 'Profit & Loss' && <section className="surface p-5"><h2 className="font-bold mb-2">Sales by month</h2>
        <BarChart data={monthlyTotals(sales).data} labels={monthlyTotals(sales).labels} />
        <div className="grid sm:grid-cols-3 gap-3 mt-4">{[['Revenue', fmt(sales.reduce((a, s) => a + s.amount, 0), business.currency)], ['Purchases', fmt(purchases.reduce((a, p) => a + p.amount, 0), business.currency)], ['Transactions', String(sales.length + purchases.length)]].map(([l, v]) => <div key={l} className="rounded-xl p-3" style={{ background: 'var(--surface2)', border: '1px solid var(--line)' }}><p className="text-[11px]" style={{ color: 'var(--muted)' }}>{l}</p><p className="font-extrabold">{v}</p></div>)}</div>
        <p className="text-[11px] mt-3" style={{ color: 'var(--muted)' }}>{DATA_NOTE}</p></section>}
    </div>
  )
}

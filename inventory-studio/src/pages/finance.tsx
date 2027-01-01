import { useEffect, useMemo, useState } from 'react'
import { Download, TrendingUp, TrendingDown, Wallet } from 'lucide-react'
import { useApp } from '../context/app-context'
import { api, ApiError } from '../lib/api'
import { fmt } from '../lib/data'
import { Head } from './inventory'
import { BarChart, Field, Modal, SearchBox } from '../components/ui'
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
// Local ISO date parts (avoid toISOString, which can shift the day by timezone).
const localISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const daysAgoISO = (days: number) => { const d = new Date(); d.setDate(d.getDate() - days); return localISO(d) }

export function Accounting() {
  const { txs, business, showToast, customers, suppliers, accountingSummary, addExpense, role } = useApp()
  const [tab, setTab] = useState<'Transactions' | 'Profit & Loss' | 'Accounts'>('Transactions')
  const [q, setQ] = useState('')
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [expenseForm, setExpenseForm] = useState({ description: '', category: 'Operating', amount: '', date: localISO(new Date()) })
  const income = accountingSummary.grossRevenue
  const expense = accountingSummary.totalExpenses
  const invValue = accountingSummary.stockValuation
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
      <Head title="Accounting" sub="Recorded revenue, cost of goods, purchases, expenses and profit or loss." action={<div className="flex gap-2">{(role === 'Owner' || role === 'Inventory manager') && <button className="btn-ghost px-4 py-2 text-sm" onClick={() => setExpenseOpen(true)}>Record expense</button>}<button className="btn-ghost px-4 py-2 text-sm" onClick={() => { downloadCSV('transactions.csv', [['Date', 'Description', 'Account', 'Type', 'Amount', 'Status'], ...txs.map(t => [t.date, t.desc, t.account, t.type, String(t.amount), t.status])]); showToast('Transactions exported as CSV.') }}><Download size={15} /> Export CSV</button></div>} />
      <p className="text-[11px] mb-4 font-semibold" style={{ color: 'var(--muted)' }}>{DATA_NOTE} Purchase totals are shown as inventory cash outflow; net profit uses COGS and recorded operating expenses.</p>
      <div className="grid sm:grid-cols-3 gap-4 mb-4">
        {[
          { l: 'Gross revenue', v: fmt(income, business.currency), i: TrendingUp, c: 'var(--ok)' },
          { l: 'Operating expenses', v: fmt(expense, business.currency), i: TrendingDown, c: 'var(--danger)' },
          { l: accountingSummary.netProfit >= 0 ? 'Net profit' : 'Net loss', v: fmt(Math.abs(accountingSummary.netProfit), business.currency), i: Wallet, c: accountingSummary.netProfit >= 0 ? 'var(--violet)' : 'var(--danger)' },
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
            {[['Gross revenue', income, 'ok'], ['Refunds', accountingSummary.totalRefunds, 'bad'], ['Net revenue', accountingSummary.totalRevenue, 'ok'], ['Cost of goods sold', accountingSummary.totalCogs, ''], ['Gross profit', accountingSummary.totalRevenue - accountingSummary.totalCogs, 'ok'], ['Inventory purchases (cash outflow)', accountingSummary.totalPurchases, ''], ['Operating expenses', expense, 'bad']].map(([l, v, k]) => (
              <div key={l as string} className="flex justify-between py-2.5 text-sm" style={{ borderTop: '1px solid var(--line)' }}><span>{l}</span><strong style={{ color: k === 'ok' ? 'var(--ok)' : k === 'bad' ? 'var(--danger)' : undefined }}>{fmt(v as number, business.currency)}</strong></div>))}
            <div className="flex justify-between py-3 mt-1 text-[15px]" style={{ borderTop: '2px solid var(--line)' }}><strong>{accountingSummary.netProfit >= 0 ? 'Net profit' : 'Net loss'}</strong><strong style={{ color: accountingSummary.netProfit >= 0 ? 'var(--ok)' : 'var(--danger)' }}>{fmt(Math.abs(accountingSummary.netProfit), business.currency)}</strong></div>
            <p className="text-[11px]" style={{ color: 'var(--muted)' }}>Net profit equals gross revenue less sale-time COGS and recorded operating expenses. Inventory purchases are shown separately to avoid counting stock twice.</p>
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
      {expenseOpen && <Modal title="Record expense" onClose={() => setExpenseOpen(false)}><form onSubmit={async e => { e.preventDefault(); const amount = Number(expenseForm.amount); if (!expenseForm.description.trim() || !expenseForm.category.trim() || !Number.isFinite(amount) || amount <= 0) { showToast('Enter a description, category and positive amount.'); return } if (await addExpense({ description: expenseForm.description, category: expenseForm.category, amount, date: expenseForm.date })) { setExpenseOpen(false); setExpenseForm({ description: '', category: 'Operating', amount: '', date: localISO(new Date()) }); showToast('Expense recorded.') } }}>
        <Field label="Description"><input className="input" style={{ paddingLeft: '.8rem' }} value={expenseForm.description} onChange={e => setExpenseForm({ ...expenseForm, description: e.target.value })} required maxLength={200} /></Field>
        <div className="grid sm:grid-cols-2 gap-x-4"><Field label="Category"><input className="input" style={{ paddingLeft: '.8rem' }} value={expenseForm.category} onChange={e => setExpenseForm({ ...expenseForm, category: e.target.value })} required maxLength={80} /></Field><Field label="Amount"><input type="number" min="0.01" step="0.01" className="input" style={{ paddingLeft: '.8rem' }} value={expenseForm.amount} onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })} required /></Field><Field label="Date"><input type="date" className="input" style={{ paddingLeft: '.8rem' }} value={expenseForm.date} onChange={e => setExpenseForm({ ...expenseForm, date: e.target.value })} required /></Field></div>
        <div className="flex gap-2 justify-end mt-5"><button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => setExpenseOpen(false)}>Cancel</button><button className="grad-btn px-5 py-2 text-sm">Save expense</button></div>
      </form></Modal>}
    </div>
  )
}

export function Reports() {
  const { products, sales, purchases, customers, business, showToast } = useApp()
  const [tab, setTab] = useState('Sales')
  const [from, setFrom] = useState(() => daysAgoISO(30)); const [to, setTo] = useState(() => localISO(new Date()))
  const [customerId, setCustomerId] = useState(''); const [productId, setProductId] = useState('')
  const [page, setPage] = useState(0); const [accountingData, setAccountingData] = useState<any>(null); const [accountingLoading, setAccountingLoading] = useState(false)
  useEffect(() => {
    if (tab !== 'Sales' && tab !== 'Profit & Loss') return
    const params = new URLSearchParams({ from_date: from, to_date: to, offset: String(page * 100), limit: '100' })
    if (customerId) params.set('customer_id', customerId)
    if (productId) params.set('product_id', productId)
    setAccountingLoading(true)
    api.get(`/api/v1/reports/accounting?${params.toString()}`).then(setAccountingData).catch((e: unknown) => showToast(e instanceof ApiError ? e.message : 'Could not load accounting records.')).finally(() => setAccountingLoading(false))
    // showToast is a fresh provider callback on each render; filters drive this request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, from, to, customerId, productId, page])
  const inRange = (d: string) => d >= from && d <= to
  const pRows = purchases.filter(p => inRange(p.date))
  const accountRows = accountingData?.items ?? []
  const accountingTotals = accountingData?.summary ?? { gross_revenue: '0', refunds: '0', revenue: '0', cogs: '0', gross_profit: '0', purchases: '0', operating_expenses: '0', net_profit: '0' }
  const money = (v: unknown) => fmt(Number(v ?? 0), business.currency)
  const exportSales = () => { downloadCSV('sales-report.csv', [['Date', 'Reference', 'Customer', 'Gross revenue', 'Refunds', 'COGS', 'Gross profit'], ...accountRows.map((s: any) => [String(s.date ?? '').slice(0, 10), s.reference, s.customer_name || 'Walk-in', String(s.gross_revenue), String(s.refunds), String(s.cogs), String(s.profit)])]); showToast('Current sales report page exported.') }
  const exportInv = () => { downloadCSV('inventory-report.csv', [['SKU', 'Product', 'Category', 'Qty', 'Unit cost', 'Selling price'], ...products.map(p => [p.sku, p.name, p.category, String(p.qty), String(p.cost), String(p.price)])]); showToast('Inventory report exported.') }
  const tabs = ['Sales', 'Purchases', 'Inventory', 'Profit & Loss'] as const
  const topCats = useMemo(() => {
    const m = new Map<string, number>(); products.forEach(p => m.set(p.category, (m.get(p.category) || 0) + p.qty * p.price)); return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [products])
  return (
    <div className="fade-up">
      <Head title="Reports" sub="Business performance at a glance — with date filters and CSV exports." />
      <div className="surface p-4 mb-4 flex flex-wrap items-end gap-3">
        <div><label className="field-label" style={{ marginTop: 0 }}>From</label><input type="date" className="input" style={{ paddingLeft: '.7rem', width: 160 }} value={from} onChange={e => { setPage(0); setFrom(e.target.value) }} /></div>
        <div><label className="field-label" style={{ marginTop: 0 }}>To</label><input type="date" className="input" style={{ paddingLeft: '.7rem', width: 160 }} value={to} onChange={e => { setPage(0); setTo(e.target.value) }} /></div>
        {tab === 'Sales' && <><div><label className="field-label" style={{ marginTop: 0 }}>Customer</label><select className="input" style={{ paddingLeft: '.7rem', width: 190 }} value={customerId} onChange={e => { setPage(0); setCustomerId(e.target.value) }}><option value="">All customers</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div><div><label className="field-label" style={{ marginTop: 0 }}>Product</label><select className="input" style={{ paddingLeft: '.7rem', width: 190 }} value={productId} onChange={e => { setPage(0); setProductId(e.target.value) }}><option value="">All products</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div></>}
        <div className="flex gap-1.5 flex-wrap">{tabs.map(t => <button key={t} className={'chip ' + (tab === t ? 'on' : '')} onClick={() => setTab(t)}>{t} report</button>)}</div>
      </div>

      {tab === 'Sales' && <>
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3 mb-4">{[['Gross revenue', accountingTotals.gross_revenue], ['Refunds', accountingTotals.refunds], ['Net revenue', accountingTotals.revenue], ['COGS', accountingTotals.cogs], ['Purchases', accountingTotals.purchases], ['Net profit/loss', accountingTotals.net_profit]].map(([label, value]) => <div className="surface p-4" key={label as string}><p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>{label}</p><strong className="block mt-1">{money(value)}</strong></div>)}</div>
        <section className="surface p-5"><div className="flex items-center justify-between mb-3"><h2 className="font-bold">Sales & accounting records</h2><button className="btn-ghost px-4 py-2 text-sm" onClick={exportSales}><Download size={15} /> Export current page</button></div>
          <div className="scroll-x"><table><thead><tr><th>Date</th><th>Reference</th><th>Customer</th><th>Items</th><th>Gross revenue</th><th>Refunds</th><th>COGS</th><th>Gross profit</th></tr></thead><tbody>{accountRows.map((s: any) => <tr key={s.id}><td>{String(s.date ?? '').slice(0, 10)}</td><td>{s.reference}</td><td className="font-semibold">{s.customer_name || 'Walk-in'}</td><td>{(s.items ?? []).map((line: any) => `${line.product_name} × ${line.quantity}`).join(', ')}</td><td className="font-bold">{money(s.gross_revenue)}</td><td>{money(s.refunds)}</td><td>{money(s.cogs)}</td><td className="font-bold" style={{ color: Number(s.profit) >= 0 ? 'var(--ok)' : 'var(--danger)' }}>{money(s.profit)}</td></tr>)}</tbody></table></div>
          {accountingLoading && <p className="py-3 text-sm" style={{ color: 'var(--muted)' }}>Loading records…</p>}{!accountingLoading && accountRows.length === 0 && <p className="py-6 text-center text-sm" style={{ color: 'var(--muted)' }}>No completed sales match this period and filters.</p>}
          <div className="flex justify-end items-center gap-3 mt-4"><span className="text-xs" style={{ color: 'var(--muted)' }}>{accountingData?.total ?? 0} records</span><button className="btn-ghost px-3 py-1.5 text-xs" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</button><button className="btn-ghost px-3 py-1.5 text-xs" disabled={!accountingData || (page + 1) * 100 >= accountingData.total} onClick={() => setPage(p => p + 1)}>Next</button></div>
        </section>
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
        <div className="grid sm:grid-cols-3 gap-3 mt-4">{[['Gross revenue', accountingTotals.gross_revenue], ['Refunds', accountingTotals.refunds], ['Net revenue', accountingTotals.revenue], ['COGS', accountingTotals.cogs], ['Purchases', accountingTotals.purchases], ['Operating expenses', accountingTotals.operating_expenses], ['Net profit / loss', accountingTotals.net_profit], ['Transactions', String(accountingData?.total ?? 0)]].map(([l, v]) => <div key={l as string} className="rounded-xl p-3" style={{ background: 'var(--surface2)', border: '1px solid var(--line)' }}><p className="text-[11px]" style={{ color: 'var(--muted)' }}>{l}</p><p className="font-extrabold">{l === 'Transactions' ? v : money(v)}</p></div>)}</div>
        <p className="text-[11px] mt-3" style={{ color: 'var(--muted)' }}>{DATA_NOTE}</p></section>}
    </div>
  )
}

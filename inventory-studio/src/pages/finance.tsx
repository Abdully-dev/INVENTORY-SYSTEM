import { useEffect, useMemo, useState } from 'react'
import { Download, TrendingUp, TrendingDown, Wallet, Banknote, CreditCard, Receipt, ArrowLeft, ArrowRight, Clock3 } from 'lucide-react'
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

export function Expenses() {
  const { expenses, business, role, addExpense, showToast } = useApp()
  const [expenseOpen, setExpenseOpen] = useState(false)
  const [expenseForm, setExpenseForm] = useState({ description: '', category: 'Operating', amount: '', date: localISO(new Date()) })
  const canRecord = role === 'Owner' || role === 'Inventory manager'
  const total = expenses.reduce((sum, expense) => sum + expense.amount, 0)
  const today = localISO(new Date())
  const todayTotal = expenses.filter(expense => expense.date === today).reduce((sum, expense) => sum + expense.amount, 0)
  return <div className="fade-up">
    <Head title="Expenses" sub="Record operating costs and see how they affect your daily profit." action={canRecord ? <button className="grad-btn px-4 py-2 text-sm" onClick={() => setExpenseOpen(true)}>Record expense</button> : undefined} />
    <div className="grid sm:grid-cols-2 gap-4 mb-4">
      {[['Today’s expenses', todayTotal], ['All recorded expenses', total]].map(([label, amount]) => <div className="surface p-4" key={label as string}><p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>{label}</p><strong className="block mt-1 text-xl">{fmt(amount as number, business.currency)}</strong></div>)}
    </div>
    <section className="surface p-5">
      <h2 className="font-bold mb-3">Recorded expenses</h2>
      <div className="scroll-x"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Amount</th></tr></thead><tbody>
        {expenses.map(expense => <tr key={expense.id}><td>{expense.date}</td><td className="font-semibold">{expense.description}</td><td>{expense.category}</td><td className="font-bold" style={{ color: 'var(--danger)' }}>−{fmt(expense.amount, business.currency)}</td></tr>)}
      </tbody></table></div>
      {expenses.length === 0 && <p className="text-sm py-8 text-center" style={{ color: 'var(--muted)' }}>No expenses recorded yet.</p>}
      <p className="text-[11px] mt-3" style={{ color: 'var(--muted)' }}>Expenses are applied to profit on the date recorded.</p>
    </section>
    {expenseOpen && <Modal title="Record expense" onClose={() => setExpenseOpen(false)}><form onSubmit={async e => { e.preventDefault(); const amount = Number(expenseForm.amount); if (!expenseForm.description.trim() || !expenseForm.category.trim() || !Number.isFinite(amount) || amount <= 0) { showToast('Enter a description, category and positive amount.'); return } if (await addExpense({ description: expenseForm.description, category: expenseForm.category, amount, date: expenseForm.date })) { setExpenseOpen(false); setExpenseForm({ description: '', category: 'Operating', amount: '', date: localISO(new Date()) }); showToast('Expense recorded.') } }}>
      <Field label="Description"><input className="input" style={{ paddingLeft: '.8rem' }} value={expenseForm.description} onChange={e => setExpenseForm({ ...expenseForm, description: e.target.value })} required maxLength={200} /></Field>
      <div className="grid sm:grid-cols-2 gap-x-4"><Field label="Category"><input className="input" style={{ paddingLeft: '.8rem' }} value={expenseForm.category} onChange={e => setExpenseForm({ ...expenseForm, category: e.target.value })} required maxLength={80} /></Field><Field label="Amount"><input type="number" min="0.01" step="0.01" className="input" style={{ paddingLeft: '.8rem' }} value={expenseForm.amount} onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })} required /></Field><Field label="Date"><input type="date" className="input" style={{ paddingLeft: '.8rem' }} value={expenseForm.date} onChange={e => setExpenseForm({ ...expenseForm, date: e.target.value })} required /></Field></div>
      <div className="flex gap-2 justify-end mt-5"><button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => setExpenseOpen(false)}>Cancel</button><button className="grad-btn px-5 py-2 text-sm">Save expense</button></div>
    </form></Modal>}
  </div>
}

export function Reports() {
  const { products, sales, purchases, customers, expenses, business, showToast } = useApp()
  const [tab, setTab] = useState('Sales')
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom'>('daily')
  const [from, setFrom] = useState(() => localISO(new Date())); const [to, setTo] = useState(() => localISO(new Date()))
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
  const accountingTotals = accountingData?.summary ?? { gross_revenue: '0', refunds: '0', revenue: '0', cogs: '0', gross_profit: '0', purchases: '0', operating_expenses: '0', cash_collected: '0', credit_unpaid: '0', net_profit: '0' }
  const money = (v: unknown) => fmt(Number(v ?? 0), business.currency)
  const localDay = (value?: string) => {
    if (!value) return ''
    if (!value.includes('T')) return value.slice(0, 10)
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? value.slice(0, 10) : localISO(d)
  }
  const rangeSales = sales.filter(s => inRange(s.date))
  const rangeExpenses = expenses.filter(e => inRange(e.date))
  const recordedCashCollected = sales.flatMap(s => s.payments ?? []).reduce((sum, p) => {
    if (!inRange(localDay(p.createdAt))) return sum
    return sum + (p.type === 'refund' ? -p.amount : p.amount)
  }, 0)
  const cashCollected = Number(accountingTotals.cash_collected ?? recordedCashCollected)
  const totalSales = rangeSales.reduce((sum, s) => sum + s.amount, 0)
  const expensesTotal = rangeExpenses.reduce((sum, e) => sum + e.amount, 0)
  const unpaidFallback = rangeSales.reduce((sum, s) => sum + Math.max(0, s.amount - (s.paid ?? 0)), 0)
  const unpaidTotal = Number(accountingTotals.credit_unpaid ?? unpaidFallback)
  const flowSlots = useMemo(() => {
    const labels = period === 'daily' ? ['8 AM', '10 AM', '12 PM', '2 PM', '4 PM', '6 PM', '8 PM'] : period === 'yearly' ? MONTHS : period === 'monthly' ? ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5'] : ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7']
    const slots = labels.map(label => ({ label, sales: 0, expenses: 0 }))
    const dateSpan = Math.max(1, Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000) + 1)
    const indexFor = (day: string, createdAt?: string) => {
      if (period === 'daily') {
        const hour = createdAt ? new Date(createdAt).getHours() : 12
        return Math.max(0, Math.min(6, Math.round((hour - 8) / 2)))
      }
      if (period === 'yearly') return Math.max(0, Math.min(11, Number(day.slice(5, 7)) - 1))
      if (period === 'monthly') return Math.max(0, Math.min(4, Math.floor((Number(day.slice(8, 10)) - 1) / 7)))
      const offset = Math.round((new Date(`${day}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000)
      return Math.max(0, Math.min(6, Math.floor(offset / dateSpan * 7)))
    }
    sales.forEach(s => (s.payments ?? []).forEach(p => {
      const day = localDay(p.createdAt)
      if (inRange(day)) slots[indexFor(day, p.createdAt)].sales += p.type === 'refund' ? -p.amount : p.amount
    }))
    rangeExpenses.forEach(e => { slots[indexFor(e.date, e.createdAt)].expenses += e.amount })
    return slots
  // The range and source records are the complete chart inputs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, from, to, sales, expenses])
  const chartMax = Math.max(1, ...flowSlots.flatMap(slot => [slot.sales, slot.expenses]))
  const recentActivity = [
    ...sales.flatMap(s => (s.payments ?? []).filter(p => inRange(localDay(p.createdAt))).map((payment, index) => ({ id: `payment-${s.id}-${index}`, date: payment.createdAt, title: s.customer, detail: `${payment.method} payment`, amount: payment.type === 'refund' ? -payment.amount : payment.amount, kind: payment.type === 'refund' ? 'expense' as const : 'sale' as const, status: payment.type === 'refund' ? 'Refund' : s.status }))),
    ...rangeSales.filter(s => (s.paid ?? 0) === 0 && s.amount > 0).map(s => ({ id: `credit-${s.id}`, date: s.createdAt ?? s.date, title: s.customer, detail: `${s.items} items · Credit`, amount: s.amount, kind: 'sale' as const, status: 'Credit' })),
    ...rangeExpenses.map(e => ({ id: `expense-${e.id}`, date: e.createdAt ?? e.date, title: e.description, detail: e.category, amount: -e.amount, kind: 'expense' as const, status: 'Expense' })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
  const rangeCaption = period === 'daily' ? `${to === localISO(new Date()) ? 'Today, ' : ''}${new Date(`${to}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : `${new Date(`${from}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${new Date(`${to}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
  const shiftRange = (direction: number) => {
    const start = new Date(`${from}T12:00:00`); const end = new Date(`${to}T12:00:00`)
    if (period === 'monthly') { start.setMonth(start.getMonth() + direction, 1); end.setMonth(end.getMonth() + direction, 1); end.setDate(new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate()) }
    else if (period === 'yearly') { start.setFullYear(start.getFullYear() + direction, 0, 1); end.setFullYear(end.getFullYear() + direction, 11, 31) }
    else { const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1); start.setDate(start.getDate() + direction * days); end.setDate(end.getDate() + direction * days) }
    setFrom(localISO(start)); setTo(localISO(end)); setPage(0)
  }
  const selectPeriod = (next: typeof period) => {
    const end = new Date(); const start = new Date(end)
    if (next === 'weekly') start.setDate(end.getDate() - 6)
    if (next === 'monthly') start.setDate(1)
    if (next === 'yearly') { start.setMonth(0, 1) }
    setPeriod(next); setPage(0)
    if (next !== 'custom') { setFrom(localISO(start)); setTo(localISO(end)) }
  }
  const exportSales = () => { downloadCSV('sales-report.csv', [['Date', 'Reference', 'Customer', 'Gross revenue', 'Refunds', 'COGS', 'Gross profit'], ...accountRows.map((s: any) => [String(s.date ?? '').slice(0, 10), s.reference, s.customer_name || 'Walk-in', String(s.gross_revenue), String(s.refunds), String(s.cogs), String(s.profit)])]); showToast('Current sales report page exported.') }
  const exportInv = () => { downloadCSV('inventory-report.csv', [['SKU', 'Product', 'Category', 'Qty', 'Unit cost', 'Selling price'], ...products.map(p => [p.sku, p.name, p.category, String(p.qty), String(p.cost), String(p.price)])]); showToast('Inventory report exported.') }
  const tabs = ['Sales', 'Purchases', 'Inventory', 'Profit & Loss'] as const
  const topCats = useMemo(() => {
    const m = new Map<string, number>(); products.forEach(p => m.set(p.category, (m.get(p.category) || 0) + p.qty * p.price)); return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [products])
  return (
    <div className="fade-up">
      <Head title="Reports" sub="Business performance at a glance — with date filters and CSV exports." action={<div className="flex items-center gap-2"><button className="btn-ghost p-2" aria-label="Previous report period" onClick={() => shiftRange(-1)}><ArrowLeft size={16} /></button><span className="text-sm font-bold px-2">{rangeCaption}</span><button className="btn-ghost p-2" aria-label="Next report period" onClick={() => shiftRange(1)}><ArrowRight size={16} /></button><button className="grad-btn px-4 py-2 text-sm" onClick={() => downloadCSV(`report-${from}-to-${to}.csv`, [['Metric', 'Amount'], ['Cash collected', String(cashCollected)], ['Total sales', String(totalSales)], ['Expenses', String(expensesTotal)], ['Credit / unpaid', String(unpaidTotal)], ['Net profit', String(accountingTotals.net_profit)], [], ['Recent activity', 'Date', 'Amount'], ...recentActivity.map(item => [item.title, item.date, String(item.amount)])])}><Download size={15} /> Export report CSV</button></div>} />
      <div className="surface p-4 mb-4 flex flex-wrap items-end gap-3">
        <div><label className="field-label" style={{ marginTop: 0 }}>View</label><select className="input" style={{ paddingLeft: '.7rem', width: 145 }} value={period} onChange={e => selectPeriod(e.target.value as typeof period)}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option><option value="custom">Custom dates</option></select></div>
        <div><label className="field-label" style={{ marginTop: 0 }}>From</label><input type="date" className="input" style={{ paddingLeft: '.7rem', width: 160 }} value={from} onChange={e => { setPeriod('custom'); setPage(0); setFrom(e.target.value) }} /></div>
        <div><label className="field-label" style={{ marginTop: 0 }}>To</label><input type="date" className="input" style={{ paddingLeft: '.7rem', width: 160 }} value={to} onChange={e => { setPeriod('custom'); setPage(0); setTo(e.target.value) }} /></div>
        {tab === 'Sales' && <><div><label className="field-label" style={{ marginTop: 0 }}>Customer</label><select className="input" style={{ paddingLeft: '.7rem', width: 190 }} value={customerId} onChange={e => { setPage(0); setCustomerId(e.target.value) }}><option value="">All customers</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div><div><label className="field-label" style={{ marginTop: 0 }}>Product</label><select className="input" style={{ paddingLeft: '.7rem', width: 190 }} value={productId} onChange={e => { setPage(0); setProductId(e.target.value) }}><option value="">All products</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div></>}
        <div className="flex gap-1.5 flex-wrap">{tabs.map(t => <button key={t} className={'chip ' + (tab === t ? 'on' : '')} onClick={() => setTab(t)}>{t} report</button>)}</div>
      </div>

      {tab === 'Sales' && <>
        <section className="surface p-5 mb-4"><div className="flex flex-wrap items-center justify-between gap-4"><div><p className="flex items-center gap-2 text-sm font-bold"><span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: 'rgba(36,157,111,.13)', color: '#15845B' }}><Banknote size={17} /></span>Cash in hand <span className="badge badge-ok">Actual collected</span></p><p className="mt-2 text-3xl font-extrabold" style={{ color: '#11764F' }}>{money(cashCollected)}</p></div><div className="flex gap-1 rounded-full p-1" style={{ background: 'rgba(255,255,255,.58)', border: '1px solid var(--line)' }}>{(['daily', 'weekly', 'monthly', 'yearly'] as const).map(view => <button key={view} className={'chip ' + (period === view ? 'on' : '')} onClick={() => selectPeriod(view)}>{view[0].toUpperCase() + view.slice(1)}</button>)}</div></div></section>
        <div className="grid grid-cols-2 xl:grid-cols-5 gap-3 mb-4">{[
          { label: 'Cash in hand', value: cashCollected, icon: Banknote, color: '#168356' },
          { label: 'Total sales', value: totalSales, icon: TrendingUp, color: '#23364F' },
          { label: 'Expenses', value: -expensesTotal, icon: Receipt, color: '#C4424E' },
          { label: 'Credit / unpaid', value: unpaidTotal, icon: CreditCard, color: '#B76A13' },
          { label: 'Net profit', value: Number(accountingTotals.net_profit), icon: Wallet, color: Number(accountingTotals.net_profit) < 0 ? '#C4424E' : '#23364F' },
        ].map(card => <div className="surface p-4" key={card.label}><div className="flex items-center justify-between"><p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>{card.label}</p><card.icon size={17} style={{ color: card.color }} /></div><strong className="block mt-2 text-lg" style={{ color: card.color }}>{card.value < 0 ? '− ' : ''}{money(Math.abs(card.value))}</strong></div>)}</div>
        <div className="grid xl:grid-cols-[1.15fr_.85fr] gap-4 mb-4">
          <section className="surface p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold">{period === 'daily' ? 'Today’s cash flow' : 'Cash flow in this period'}</h2><p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>{period === 'daily' ? 'Collections and expenses by time of day' : 'Collections and expenses across the selected period'}</p></div><Clock3 size={17} style={{ color: 'var(--muted)' }} /></div>
            <div className="mt-5 flex h-48 items-end gap-2 border-b px-1" style={{ borderColor: 'var(--line-strong)' }}>{flowSlots.map((slot, i) => <div key={`${slot.label}-${i}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"><div className="flex h-[82%] w-full items-end justify-center gap-1"><div title={`Sales / cash ${money(slot.sales)}`} className="w-[30%] min-w-[5px] rounded-t" style={{ height: `${Math.max(slot.sales > 0 ? 3 : 0, Math.max(0, slot.sales) / chartMax * 100)}%`, background: 'linear-gradient(180deg,#42B984,#3888D9)' }} /><div title={`Expenses ${money(slot.expenses)}`} className="w-[30%] min-w-[5px] rounded-t" style={{ height: `${Math.max(slot.expenses > 0 ? 3 : 0, slot.expenses / chartMax * 100)}%`, background: '#DF5D64' }} /></div><span className="mt-2 text-[10px]" style={{ color: 'var(--muted)' }}>{slot.label}</span></div>)}</div>
            <div className="mt-4 flex justify-center gap-5 text-xs"><span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: '#42B984' }} />Sales / cash collected</span><span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: '#DF5D64' }} />Expenses</span></div>
          </section>
          <section className="surface p-5"><div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Recent activity</h2><button className="text-xs font-bold" style={{ background: 'none', border: 0, color: 'var(--violet)' }} onClick={() => document.getElementById('report-sales-records')?.scrollIntoView({ behavior: 'smooth' })}>View all</button></div>
            {recentActivity.map(item => <div key={item.id} className="flex items-center gap-3 py-3" style={{ borderTop: '1px solid var(--line)' }}><span className="grid h-9 w-9 flex-none place-items-center rounded-full" style={{ color: item.kind === 'sale' ? '#2767BB' : '#C4424E', background: item.kind === 'sale' ? 'rgba(65,126,213,.12)' : 'rgba(214,85,95,.12)' }}>{item.kind === 'sale' ? <Banknote size={16} /> : <Receipt size={16} />}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{item.title}</p><p className="truncate text-xs" style={{ color: 'var(--muted)' }}>{item.detail} · {String(item.date).slice(0, 10)}</p></div><div className="text-right"><strong className="whitespace-nowrap text-sm" style={{ color: item.kind === 'expense' ? '#C4424E' : 'var(--ink)' }}>{item.amount < 0 ? '− ' : '+ '}{money(Math.abs(item.amount))}</strong>{item.kind === 'sale' && <span className={'badge block mt-1 ' + (item.status === 'Paid' ? 'badge-ok' : item.status === 'Partial' ? 'badge-warn' : 'badge-info')}>{item.status}</span>}</div></div>)}
            {recentActivity.length === 0 && <p className="py-8 text-center text-sm" style={{ color: 'var(--muted)' }}>No activity recorded in this period.</p>}
          </section>
        </div>
        <section id="report-sales-records" className="surface p-5"><div className="flex items-center justify-between mb-3"><h2 className="font-bold">Sales & accounting records</h2><button className="btn-ghost px-4 py-2 text-sm" onClick={exportSales}><Download size={15} /> Export current page</button></div>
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

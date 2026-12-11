import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TrendingUp, ShoppingBag, Boxes, PiggyBank, AlertTriangle, ArrowRight, CalendarDays } from 'lucide-react'
import { useApp } from '../context/app-context'
import { fmt, activity, stockStatus } from '../lib/data'
import { LineChart, deltaBadge } from '../components/ui'
import { DEMO_LABEL } from '../config'

const ranges = ['Last 7 days', 'Last 30 days', 'Last 40 days', 'This month', 'All time'] as const

export function Dashboard() {
  const { products, sales, purchases, business } = useApp()
  const [range, setRange] = useState<string>('Last 40 days')
  const factor = range === 'Last 7 days' ? 0.28 : range === 'All time' ? 2.4 : range === 'This month' ? 0.78 : 1
  const totSales = sales.reduce((a, s) => a + s.amount, 0) * factor
  const totPurch = purchases.reduce((a, s) => a + s.amount, 0) * factor
  // Indicative: ~42% gross margin on sales, less ~19% operating costs.
  const profit = totSales * 0.42 - totSales * 0.19
  const stockVal = products.reduce((a, p) => a + p.qty * p.cost, 0)
  const low = products.filter(p => p.qty <= p.threshold)
  const cards = [
    { label: 'Total sales', value: fmt(totSales, business.currency), d: '+8.2%', icon: TrendingUp, bg: 'var(--tile-violet-bg)', fg: 'var(--tile-violet-fg)' },
    { label: 'Total purchases', value: fmt(totPurch, business.currency), d: '+3.1%', icon: ShoppingBag, bg: 'var(--tile-orange-bg)', fg: 'var(--tile-orange-fg)' },
    { label: 'Total stock value', value: fmt(stockVal, business.currency), d: '+6.3%', icon: Boxes, bg: 'var(--tile-coral-bg)', fg: 'var(--tile-coral-fg)' },
    { label: 'Profit (est.)', value: fmt(profit, business.currency), d: '+18.3%', icon: PiggyBank, bg: 'var(--tile-green-bg)', fg: 'var(--tile-green-fg)' },
  ]
  const recent = useMemo(() => [...sales].slice(0, 5), [sales])
  return (
    <div className="fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div><h1 className="text-2xl font-extrabold tracking-tight">Dashboard</h1><p className="text-sm" style={{ color: 'var(--muted)' }}>Here’s what’s happening with <strong>{business.name}</strong> today.</p></div>
        <label className="flex items-center gap-2 text-sm"><CalendarDays size={15} style={{ color: 'var(--muted)' }} />
          <span className="sr-only">Date range</span>
          <select value={range} onChange={e => setRange(e.target.value)} className="input" style={{ width: 160, padding: '.45rem 1.8rem .45rem .7rem' }}>{ranges.map(r => <option key={r}>{r}</option>)}</select>
        </label>
      </div>
      <p className="text-[11px] mb-4 font-semibold" style={{ color: 'var(--warn)' }}>⚠ {DEMO_LABEL}</p>

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
        {cards.map(c => (
          <div key={c.label} className="surface p-4 flex items-start justify-between">
            <div><p className="text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>{c.label}</p>
              <p className="text-lg font-extrabold mt-1">{c.value}</p><p className="mt-1 flex items-center gap-2"><span className="text-[11px] font-bold" style={{ color: 'var(--ok)' }}>{c.d}</span><span className="text-[11px]" style={{ color: 'var(--muted)' }}>vs prev. period</span></p></div>
            <span className="w-10 h-10 rounded-xl grid place-items-center" style={{ background: c.bg, color: c.fg }}><c.icon size={19} /></span>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <section className="surface p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-2"><h2 className="font-bold">Sales overview</h2>
            <div className="flex gap-3 text-[11px]" style={{ color: 'var(--muted)' }}><span><span style={{ color: 'var(--violet)' }}>■</span> This period</span><span><span style={{ color: 'var(--orange)' }}>■</span> Previous</span></div></div>
          <LineChart data={[42, 58, 51, 74, 66, 92, 108].map(v => v * factor + 8)} labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']} />
        </section>
        <section className="surface p-5">
          <div className="flex justify-between items-center mb-3"><h2 className="font-bold">Recent activity</h2><Link to="/app/sales" className="text-xs font-bold" style={{ color: 'var(--violet)' }}>View all →</Link></div>
          {activity.map((a, i) => (
            <div key={i} className="flex gap-3 py-2.5" style={{ borderTop: i ? '1px solid var(--line)' : undefined }}>
              <span className="w-8 h-8 rounded-lg grid place-items-center flex-none text-[13px]" style={{ background: 'var(--surface2)' }}>{['🧾', '⚠', '📦', '💳'][i]}</span>
              <div><p className="text-[13px] font-semibold leading-snug">{a.title}</p><p className="text-[11px]" style={{ color: 'var(--muted)' }}>{a.meta}</p></div>
            </div>
          ))}
        </section>
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mt-4">
        <section className="surface p-5 lg:col-span-2 scroll-x">
          <div className="flex justify-between items-center"><h2 className="font-bold">Recent transactions</h2><Link to="/app/sales" className="text-xs font-bold inline-flex items-center gap-1" style={{ color: 'var(--violet)' }}>Open sales <ArrowRight size={13} /></Link></div>
          <table className="mt-2"><thead><tr><th>Date</th><th>Customer</th><th>Items</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>{recent.map(s => <tr key={s.id}><td>{s.date}</td><td className="font-semibold">{s.customer}</td><td>{s.items}</td><td className="font-bold">{fmt(s.amount, business.currency)}</td><td><span className={'badge ' + (s.status === 'Paid' ? 'badge-ok' : s.status === 'Pending' ? 'badge-warn' : 'badge-info')}>{s.status}</span></td></tr>)}</tbody></table>
        </section>
        <section className="surface p-5">
          <h2 className="font-bold flex items-center gap-2"><AlertTriangle size={17} style={{ color: 'var(--warn)' }} /> Low-stock alerts</h2>
          {low.length === 0 ? <p className="text-sm mt-3" style={{ color: 'var(--muted)' }}>All products are above their reorder thresholds.</p> :
            low.map(p => <div key={p.id} className="flex justify-between items-center py-2.5 gap-2" style={{ borderTop: '1px solid var(--line)' }}>
              <div className="min-w-0"><p className="text-[13px] font-semibold truncate">{p.name}</p><p className="text-[11px]" style={{ color: 'var(--muted)' }}>Threshold {p.threshold} {p.unit}</p></div>
              <span className={'badge ' + (p.qty === 0 ? 'badge-bad' : 'badge-warn')}>{p.qty} {stockStatus(p).toLowerCase()}</span></div>)}
          <Link to="/app/purchases" className="btn-ghost w-full py-2 text-[13px] mt-3">Create purchase order</Link>
        </section>
      </div>
      <div className="mt-4">{deltaBadge('Prototype data — figures are illustrative, not live financials.')}</div>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TrendingUp, ShoppingBag, Boxes, PiggyBank, AlertTriangle, ArrowRight, CalendarDays } from 'lucide-react'
import { useApp } from '../context/app-context'
import { fmt, stockStatus } from '../lib/data'
import { LineChart, deltaBadge } from '../components/ui'
import { DATA_NOTE } from '../config'

const ranges = ['Last 7 days', 'Last 30 days', 'Last 40 days', 'This month', 'All time'] as const

const DAY = 86400000
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const pct = (cur: number, prev: number) => prev > 0 ? `${cur >= prev ? '+' : ''}${(((cur - prev) / prev) * 100).toFixed(1)}%` : '—'

export function Dashboard() {
  const { products, sales, purchases, business } = useApp()
  const [range, setRange] = useState<string>('Last 40 days')
  const now = new Date()
  const periodDays = range === 'Last 7 days' ? 7 : range === 'Last 30 days' ? 30 : range === 'Last 40 days' ? 40 : range === 'This month' ? now.getDate() : Infinity
  const inWin = (date: string, startOffset: number, length: number) => {
    const t = new Date(date + 'T00:00:00').getTime()
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const start = today0 - startOffset * DAY
    return t >= start && t < start + length * DAY
  }
  const sumWin = (rows: { date: string; amount: number }[], startOffset: number, length: number) =>
    rows.reduce((a, r) => a + (inWin(r.date, startOffset, length) ? r.amount : 0), 0)
  const totSales = periodDays === Infinity ? sales.reduce((a, s) => a + s.amount, 0) : sumWin(sales, periodDays - 1, periodDays)
  const prevSales = periodDays === Infinity ? 0 : sumWin(sales, periodDays * 2 - 1, periodDays)
  const totPurch = periodDays === Infinity ? purchases.reduce((a, p) => a + p.amount, 0) : sumWin(purchases, periodDays - 1, periodDays)
  const prevPurch = periodDays === Infinity ? 0 : sumWin(purchases, periodDays * 2 - 1, periodDays)
  // Indicative: ~42% gross margin on sales, less ~19% operating costs.
  const profit = totSales * 0.42 - totSales * 0.19
  const prevProfit = prevSales * 0.42 - prevSales * 0.19
  const stockVal = products.reduce((a, p) => a + p.qty * p.cost, 0)
  const low = products.filter(p => p.qty <= p.threshold)
  const cards = [
    { label: 'Total sales', value: fmt(totSales, business.currency), d: pct(totSales, prevSales), icon: TrendingUp, bg: 'var(--tile-violet-bg)', fg: 'var(--tile-violet-fg)' },
    { label: 'Total purchases', value: fmt(totPurch, business.currency), d: pct(totPurch, prevPurch), icon: ShoppingBag, bg: 'var(--tile-orange-bg)', fg: 'var(--tile-orange-fg)' },
    { label: 'Total stock value', value: fmt(stockVal, business.currency), d: 'current', icon: Boxes, bg: 'var(--tile-coral-bg)', fg: 'var(--tile-coral-fg)' },
    { label: 'Profit (est.)', value: fmt(profit, business.currency), d: pct(profit, prevProfit), icon: PiggyBank, bg: 'var(--tile-green-bg)', fg: 'var(--tile-green-fg)' },
  ]
  const recent = useMemo(() => [...sales].slice(0, 5), [sales])
  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const last7 = Array.from({ length: 7 }, (_, i) => { const d = new Date(now.getTime() - (6 - i) * DAY); return isoDay(d) })
  const chartData = last7.map(day => sales.filter(s => s.date === day).reduce((a, s) => a + s.amount, 0))
  const chartPrev = last7.map((_, i) => { const d = new Date(now.getTime() - (13 - i) * DAY); const day = isoDay(d); return sales.filter(s => s.date === day).reduce((a, s) => a + s.amount, 0) })
  const chartLabels = last7.map(day => dayLabels[new Date(day + 'T00:00:00').getDay()])
  const activity = [
    ...sales.slice(0, 2).map(s => ({ title: `Sale ${s.reference ?? ''} recorded`.trim(), meta: `${fmt(s.amount, business.currency)} · ${s.customer} · ${s.date}` })),
    ...purchases.slice(0, 1).map(p => ({ title: `Purchase ${p.reference ?? ''} recorded`.trim(), meta: `${fmt(p.amount, business.currency)} · ${p.supplier} · ${p.date}` })),
    ...low.slice(0, 1).map(p => ({ title: `Low stock: ${p.name}`, meta: `${p.qty} remaining · threshold ${p.threshold}` })),
  ].slice(0, 4)
  return (
    <div className="fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div><h1 className="text-2xl font-extrabold tracking-tight">Dashboard</h1><p className="text-sm" style={{ color: 'var(--muted)' }}>Here’s what’s happening with <strong>{business.name}</strong> today.</p></div>
        <label className="flex items-center gap-2 text-sm"><CalendarDays size={15} style={{ color: 'var(--muted)' }} />
          <span className="sr-only">Date range</span>
          <select value={range} onChange={e => setRange(e.target.value)} className="input" style={{ width: 160, padding: '.45rem 1.8rem .45rem .7rem' }}>{ranges.map(r => <option key={r}>{r}</option>)}</select>
        </label>
      </div>
      <p className="text-[11px] mb-4 font-semibold" style={{ color: 'var(--muted)' }}>{DATA_NOTE}</p>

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
          <LineChart data={chartData} prev={chartPrev} labels={chartLabels} />
        </section>
        <section className="surface p-5">
          <div className="flex justify-between items-center mb-3"><h2 className="font-bold">Recent activity</h2><Link to="/app/sales" className="text-xs font-bold" style={{ color: 'var(--violet)' }}>View all →</Link></div>
          {activity.length === 0 && <p className="text-sm py-3" style={{ color: 'var(--muted)' }}>No activity yet — record a sale or purchase to see it here.</p>}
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
          <Link to="/app/purchases" className="btn-ghost w-full py-2 text-[13px] mt-3">View purchases</Link>
        </section>
      </div>
      <div className="mt-4">{deltaBadge('Figures calculated from backend records. Profit is an estimate.')}</div>
    </div>
  )
}

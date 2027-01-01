import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Boxes, CalendarDays, CircleDollarSign, Package, PackageCheck, ShoppingBag, TrendingDown, TrendingUp, TriangleAlert } from 'lucide-react'
import { useApp } from '../context/app-context'
import { fmt, stockStatus } from '../lib/data'
import { DATA_NOTE } from '../config'
import { api } from '../lib/api'

const ranges = ['Last 7 days', 'Last 30 days', 'Last 40 days', 'This month', 'All time'] as const
const DAY = 86400000
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const pct = (cur: number, prev: number) => prev > 0 ? `${cur >= prev ? '+' : ''}${(((cur - prev) / prev) * 100).toFixed(1)}%` : '—'
const chartColors = ['#5269E8', '#53B9DC', '#4BD1B4', '#8A77EE', '#F0B85C', '#E888A6']

export function Dashboard() {
  const { products, sales, purchases, business, accountingSummary } = useApp()
  const [range, setRange] = useState<string>('Last 40 days')
  const now = new Date()
  const periodDays = range === 'Last 7 days' ? 7 : range === 'Last 30 days' ? 30 : range === 'Last 40 days' ? 40 : range === 'This month' ? now.getDate() : Infinity
  const [rangeSales, setRangeSales] = useState(0); const [previousRangeSales, setPreviousRangeSales] = useState(0); const [trend, setTrend] = useState<{ date: string; total: string }[]>([])
  useEffect(() => {
    const days = periodDays === Infinity ? 40 : periodDays
    api.get(`/api/v1/reports/sales-trend?days=${days}&today_date=${isoDay(now)}`).then(data => { setTrend(data.items ?? []); setRangeSales(Number(data.total ?? 0)); setPreviousRangeSales(Number(data.previous_total ?? 0)) }).catch(() => { setTrend([]); setRangeSales(0); setPreviousRangeSales(0) })
  }, [periodDays])
  const inWin = (date: string, startOffset: number, length: number) => {
    const t = new Date(date + 'T00:00:00').getTime()
    const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const start = today0 - startOffset * DAY
    return t >= start && t < start + length * DAY
  }
  const sumWin = (rows: { date: string; amount: number }[], startOffset: number, length: number) => rows.reduce((a, r) => a + (inWin(r.date, startOffset, length) ? r.amount : 0), 0)
  const totSales = periodDays === Infinity ? accountingSummary.totalRevenue : rangeSales
  const prevSales = periodDays === Infinity ? 0 : previousRangeSales
  const totPurch = periodDays === Infinity ? purchases.reduce((a, p) => a + p.amount, 0) : sumWin(purchases, periodDays - 1, periodDays)
  const stockVal = accountingSummary.stockValuation
  const units = products.reduce((a, p) => a + p.qty, 0)
  const low = products.filter(p => p.qty <= p.threshold)
  const out = products.filter(p => p.qty === 0)
  const healthy = products.filter(p => p.qty > p.threshold)
  const categories = useMemo(() => {
    const groups = new Map<string, number>()
    products.forEach(p => groups.set(p.category || 'Uncategorized', (groups.get(p.category || 'Uncategorized') || 0) + p.qty * p.cost))
    return [...groups.entries()].sort((a, b) => b[1] - a[1])
  }, [products])
  const categoryTotal = categories.reduce((sum, [, amount]) => sum + amount, 0)
  const donutStops = categories.length ? categories.reduce<{ angle: number; stops: string[] }>((acc, [, amount], i) => {
    const end = acc.angle + (categoryTotal ? amount / categoryTotal * 360 : 0)
    return { angle: end, stops: [...acc.stops, `${chartColors[i % chartColors.length]} ${acc.angle}deg ${end}deg`] }
  }, { angle: 0, stops: [] }).stops.join(', ') : '#DCE7F5 0deg 360deg'
  const recent = useMemo(() => [...sales].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4), [sales])
  const lowRows = [...low].sort((a, b) => (a.qty - a.threshold) - (b.qty - b.threshold)).slice(0, 5)
  const last7 = Array.from({ length: 7 }, (_, i) => { const d = new Date(now.getTime() - (6 - i) * DAY); return isoDay(d) })
  const chartData = last7.map(day => trend.filter(s => s.date === day).reduce((a, s) => a + Number(s.total), 0))
  const maxChart = Math.max(...chartData, 1)
  const points = chartData.map((v, i) => `${i * 100 / Math.max(chartData.length - 1, 1)},${88 - v / maxChart * 70}`).join(' ')
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const cards = [
    { label: 'Stock value', value: fmt(stockVal, business.currency), meta: 'At cost price', icon: CircleDollarSign, color: '#536CE8' },
    { label: 'Products', value: String(products.length), meta: 'In your catalogue', icon: Package, color: '#38A9CF' },
    { label: 'Units in stock', value: units.toLocaleString(), meta: 'Across all products', icon: Boxes, color: '#31B99C' },
    { label: 'Low stock', value: String(low.length), meta: 'At reorder threshold', icon: TriangleAlert, color: '#E5A947' },
    { label: 'Out of stock', value: String(out.length), meta: 'Need replenishment', icon: PackageCheck, color: '#E27A93' },
    { label: 'Sales', value: fmt(totSales, business.currency), meta: `${pct(totSales, prevSales)} vs prior period`, icon: TrendingUp, color: '#7865E9' },
    { label: "Today's sales", value: fmt(accountingSummary.todaySales, business.currency), meta: 'Completed sales today', icon: CircleDollarSign, color: '#268F72' },
    { label: 'Total revenue', value: fmt(accountingSummary.grossRevenue, business.currency), meta: 'Before refunds', icon: TrendingUp, color: '#465EC8' },
    { label: 'Cost of goods sold', value: fmt(accountingSummary.totalCogs, business.currency), meta: 'Cost captured at sale time', icon: Boxes, color: '#D4933A' },
    { label: 'Purchases', value: fmt(accountingSummary.totalPurchases, business.currency), meta: 'Inventory bought', icon: ShoppingBag, color: '#199F9C' },
    { label: 'Net profit / loss', value: fmt(accountingSummary.netProfit, business.currency), meta: accountingSummary.netProfit >= 0 ? 'Profit after COGS and expenses' : 'Loss after COGS and expenses', icon: accountingSummary.netProfit >= 0 ? TrendingUp : TrendingDown, color: accountingSummary.netProfit >= 0 ? '#268F72' : '#C84A5A' },
  ]
  const stockPercent = products.length ? Math.round(healthy.length / products.length * 100) : 0

  return <div className="dashboard-page fade-up">
    <div className="dash-heading">
      <div><p className="eyebrow">BUSINESS OVERVIEW</p><h1>Inventory dashboard</h1><p>Live stock and trading activity for <strong>{business.name}</strong>.</p></div>
      <label className="dash-range"><CalendarDays size={15} /><span className="sr-only">Date range</span><select value={range} onChange={e => setRange(e.target.value)} className="input">{ranges.map(r => <option key={r}>{r}</option>)}</select></label>
    </div>
    <p className="dash-note">{DATA_NOTE}</p>

    <div className="dash-kpis">{cards.map(c => <article className="dash-kpi surface" key={c.label}>
      <div><p>{c.label}</p><strong>{c.value}</strong><small>{c.meta}</small></div><span style={{ color: c.color, background: `${c.color}16` }}><c.icon size={17} /></span>
    </article>)}</div>

    <div className="dash-grid dash-grid-main">
      <section className="dash-panel surface dash-category">
        <div className="dash-panel-head"><div><h2>Inventory by category</h2><p>Stock value at cost</p></div><Link to="/app/products" aria-label="Open products"><ArrowRight size={16} /></Link></div>
        <div className="dash-donut-row"><div className="dash-donut" style={{ background: `conic-gradient(${donutStops})` }}><div><strong>{fmt(categoryTotal, business.currency)}</strong><small>Total value</small></div></div>
          <div className="dash-legend">{categories.length ? categories.slice(0, 5).map(([name, amount], i) => <div key={name}><i style={{ background: chartColors[i % chartColors.length] }} /><span>{name}</span><b>{categoryTotal ? Math.round(amount / categoryTotal * 100) : 0}%</b></div>) : <p>No product categories yet.</p>}</div></div>
      </section>

      <section className="dash-panel surface dash-sales-chart">
        <div className="dash-panel-head"><div><h2>Sales movement</h2><p>Daily recorded sales · last 7 days</p></div><Link to="/app/reports" aria-label="Open reports"><ArrowRight size={16} /></Link></div>
        {sales.length ? <div className="dash-chart-wrap"><div className="dash-chart-value">{fmt(chartData.reduce((a, v) => a + v, 0), business.currency)}<span> this week</span></div><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Daily sales movement for the last seven days"><defs><linearGradient id="sales-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#4C78EE" stopOpacity=".28"/><stop offset="1" stopColor="#4C78EE" stopOpacity="0"/></linearGradient></defs><path d={`M 0 100 L ${points} L 100 100 Z`} fill="url(#sales-fill)"/><polyline points={points} fill="none" stroke="#4C78EE" strokeWidth="2.2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/>{chartData.map((v, i) => <circle key={i} cx={i * 100 / Math.max(chartData.length - 1, 1)} cy={88 - v / maxChart * 70} r="1.4" fill="#fff" stroke="#4C78EE" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}</svg><div className="dash-chart-days">{last7.map(day => <span key={day}>{days[new Date(`${day}T00:00:00`).getDay()]}</span>)}</div></div> : <div className="dash-empty-chart">Sales will appear here when recorded.</div>}
      </section>

      <section className="dash-panel surface dash-health">
        <div className="dash-panel-head"><div><h2>Stock health</h2><p>Products above threshold</p></div><Link to="/app/inventory" aria-label="Open inventory"><ArrowRight size={16} /></Link></div>
        <div className="dash-health-ring" style={{ '--health': `${stockPercent}%` } as React.CSSProperties}><div><strong>{stockPercent}%</strong><small>Healthy</small></div></div>
        <div className="dash-health-list"><span><i className="healthy-dot"/>Healthy <b>{healthy.length}</b></span><span><i className="low-dot"/>Low stock <b>{low.length}</b></span><span><i className="out-dot"/>Out of stock <b>{out.length}</b></span></div>
      </section>
    </div>

    <div className="dash-grid dash-grid-lower">
      <section className="dash-panel surface dash-category-list"><div className="dash-panel-head"><div><h2>Category breakdown</h2><p>Current inventory value</p></div></div>
        {categories.length ? categories.slice(0, 5).map(([name, amount], i) => <div className="dash-progress-row" key={name}><div><span>{name}</span><b>{fmt(amount, business.currency)}</b></div><div><i style={{ width: `${categoryTotal ? Math.max(3, amount / categoryTotal * 100) : 0}%`, background: chartColors[i % chartColors.length] }} /></div></div>) : <p className="dash-empty">Add products to see category value.</p>}
      </section>
      <section className="dash-panel surface dash-flow"><div className="dash-panel-head"><div><h2>Stock flow</h2><p>Recorded in selected period</p></div></div>
        <div className="dash-flow-stats"><div><span className="flow-icon sales-icon"><TrendingUp size={16}/></span><small>Sales</small><strong>{fmt(totSales, business.currency)}</strong><em>{sales.length} records</em></div><div><span className="flow-icon purchases-icon"><ShoppingBag size={16}/></span><small>Purchases</small><strong>{fmt(totPurch, business.currency)}</strong><em>{purchases.length} records</em></div></div>
        <Link className="dash-text-link" to="/app/reports">View reports <ArrowRight size={13}/></Link>
      </section>
      <section className="dash-panel surface dash-activity"><div className="dash-panel-head"><div><h2>Recent activity</h2><p>Latest sales recorded</p></div><Link to="/app/sales" aria-label="Open sales"><ArrowRight size={16}/></Link></div>
        {recent.length ? recent.map(s => <div className="dash-activity-row" key={s.id}><span className="activity-mark"><CircleDollarSign size={15}/></span><div><b>{s.customer}</b><small>{s.date} · {s.items} item{s.items === 1 ? '' : 's'}</small></div><strong>{fmt(s.amount, business.currency)}</strong></div>) : <p className="dash-empty">No sales have been recorded yet.</p>}
      </section>
    </div>

    <section className="dash-panel surface dash-risk"><div className="dash-panel-head"><div><h2>Accounts at risk</h2><p>Products at or below their reorder threshold</p></div><Link className="dash-text-link" to="/app/inventory">View inventory <ArrowRight size={13}/></Link></div>
      {lowRows.length ? <div className="scroll-x"><table><thead><tr><th>Product</th><th>SKU</th><th>Stock level</th><th>Threshold</th><th>Stock status</th><th>Unit value</th></tr></thead><tbody>{lowRows.map(p => <tr key={p.id}><td className="font-semibold">{p.name}</td><td>{p.sku}</td><td><div className="risk-meter"><i style={{ width: `${p.threshold > 0 ? Math.min(100, p.qty / p.threshold * 100) : 0}%`, background: p.qty === 0 ? '#E57B91' : '#E7AE4D' }}/></div>{p.qty} {p.unit}</td><td>{p.threshold} {p.unit}</td><td><span className={`badge ${p.qty === 0 ? 'badge-bad' : 'badge-warn'}`}>{stockStatus(p)}</span></td><td>{fmt(p.cost, business.currency)}</td></tr>)}</tbody></table></div> : <p className="dash-empty dash-risk-empty">All products are above their reorder thresholds.</p>}
    </section>
  </div>
}

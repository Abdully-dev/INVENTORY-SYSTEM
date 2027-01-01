import { createElement, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Banknote, Boxes, CreditCard, Plus, RotateCcw, ShoppingCart, TriangleAlert, X } from 'lucide-react'
import { useApp } from '../context/app-context'
import { fmt, stockStatus } from '../lib/data'
import { api } from '../lib/api'
import { Field, Modal } from '../components/ui'
import type { Sale } from '../lib/types'



const DAY = 86400000
const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const localDay = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value.slice(0, 10) : isoDay(date)
}
type TrendDay = { date: string; total: string; count: number }
type TopProduct = { product_id: string; name: string; sku: string; quantity_sold: number; revenue: string }






function buildSplinePath(points: { x: number; y: number }[], tension = 0.25) {
  if (!points.length) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1]
    const cp1x = p1.x + (p2.x - p0.x) * tension
    const cp1y = Math.min(92, Math.max(8, p1.y + (p2.y - p0.y) * tension))
    const cp2x = p2.x - (p3.x - p1.x) * tension
    const cp2y = Math.min(92, Math.max(8, p2.y - (p3.y - p1.y) * tension))
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
  }
  return d
}






export function Dashboard() {
  const { userName, role, products, sales, business, accountingSummary, updateSale, showToast } = useApp()
  const [range, setRange] = useState<7 | 30 | 365>(7)
  const [trend, setTrend] = useState<TrendDay[]>([])
  const [topProducts, setTopProducts] = useState<TopProduct[]>([])
  const [todayCash, setTodayCash] = useState<number | null>(null)
  const [creditBalance, setCreditBalance] = useState<number | null>(null)
  const [collectSale, setCollectSale] = useState<Sale | null>(null)
  const [collectAmount, setCollectAmount] = useState('')
  const [savingPayment, setSavingPayment] = useState(false)
  const today = isoDay(new Date())

  useEffect(() => {
    const currentDate = new Date()
    const currentDay = isoDay(currentDate)
    const yearToDateDays = Math.floor((new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate()).getTime() - new Date(currentDate.getFullYear(), 0, 1).getTime()) / DAY) + 1
    Promise.all([
      api.get(`/api/v1/reports/sales-trend?days=${range === 365 ? yearToDateDays : range}&today_date=${isoDay(currentDate)}`),
      api.get('/api/v1/reports/best-selling?limit=4'),
      api.get(`/api/v1/reports/accounting?from_date=${currentDay}&to_date=${currentDay}&limit=1`),
      api.get('/api/v1/reports/accounting?limit=1'),
    ]).then(([trendData, productData, todayData, creditData]) => {
      setTrend(trendData.items ?? [])
      setTopProducts(productData.items ?? [])
      setTodayCash(Number(todayData.summary?.cash_collected ?? 0))
      setCreditBalance(Number(creditData.summary?.credit_unpaid ?? 0))
    }).catch(() => { setTrend([]); setTopProducts([]); setTodayCash(null); setCreditBalance(null) })
  }, [range])

  const chartBuckets = useMemo(() => {
    const now = new Date()
    if (range === 7) return Array.from({ length: 7 }, (_, index) => { const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index)); const end = new Date(start); end.setDate(end.getDate() + 1); return { start: isoDay(start), end: isoDay(end), label: start.toLocaleDateString(undefined, { weekday: 'short' }) } })
    if (range === 365) return Array.from({ length: now.getMonth() + 1 }, (_, month) => { const start = new Date(now.getFullYear(), month, 1); const end = new Date(now.getFullYear(), month + 1, 1); return { start: isoDay(start), end: isoDay(end), label: start.toLocaleDateString(undefined, { month: 'short' }) } })
    const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)
    return Array.from({ length: 10 }, (_, index) => { const start = new Date(startDate); start.setDate(start.getDate() + index * 3); const end = new Date(start); end.setDate(end.getDate() + 3); return { start: isoDay(start), end: isoDay(end), label: start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) } })
  }, [range])
  const cashByDay = useMemo(() => {
    const totals = new Map<string, number>()
    sales.forEach(sale => sale.payments?.forEach(payment => {
      const day = localDay(payment.createdAt)
      totals.set(day, (totals.get(day) ?? 0) + (payment.type === 'refund' ? -payment.amount : payment.amount))
    }))
    return totals
  }, [sales])
  const salesValues = chartBuckets.map(bucket => trend.filter(item => item.date >= bucket.start && item.date < bucket.end).reduce((sum, item) => sum + Number(item.total), 0))
  const cashValues = chartBuckets.map(bucket => [...cashByDay.entries()].reduce((sum, [day, amount]) => sum + (day >= bucket.start && day < bucket.end ? amount : 0), 0))
  const maxValue = Math.max(1, ...salesValues, ...cashValues)
  const toCoords = (values: number[]) => values.map((value, index) => ({ x: index * 100 / Math.max(values.length - 1, 1), y: 88 - Math.max(0, value) / maxValue * 66 }))
  const salesCurve = buildSplinePath(toCoords(salesValues))
  const cashCurve = buildSplinePath(toCoords(cashValues))

  const cashToday = todayCash ?? cashByDay.get(today) ?? 0
  const pendingSales = [...sales].map(sale => ({ sale, balance: Math.max(0, sale.amount - (sale.paid ?? 0)) })).filter(item => item.balance > 0).sort((a, b) => b.balance - a.balance)
  const lowProducts = [...products].filter(product => product.qty <= product.threshold).sort((a, b) => a.qty - b.qty).slice(0, 4)
  const lowCount = products.filter(product => product.qty <= product.threshold).length
  const showCollect = (sale: Sale) => { setCollectSale(sale); setCollectAmount('') }
  const savePayment = async (event: FormEvent) => {
    event.preventDefault()
    if (!collectSale) return
    const amount = Number(collectAmount)
    const balance = Math.max(0, collectSale.amount - (collectSale.paid ?? 0))
    if (!Number.isFinite(amount) || amount <= 0 || amount > balance) { showToast(`Enter an amount from 0.01 up to ${fmt(balance, business.currency)}.`); return }
    setSavingPayment(true)
    const saved = await updateSale(collectSale, amount)
    setSavingPayment(false)
    if (saved) { setCollectSale(null); setCollectAmount(''); showToast('Payment recorded.') }
  }

  return <div className="dashboard-page fade-up">
    <div className="dash-heading">
      <div><h1>Welcome back, {userName.split(' ')[0] || 'there'}</h1><p>Here’s what’s happening with <strong>{business.name}</strong> today, {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}.</p></div>
      <div className="dash-quick-actions">{(role === 'Owner' || role === 'Inventory manager') && <Link className="btn-ghost px-4 py-2 text-sm" to="/app/expenses"><Plus size={15} /> Record expense</Link>}<Link className="grad-btn px-4 py-2 text-sm" to="/app/sales"><Plus size={15} /> New sale</Link></div>
    </div>

    <div className="dash-kpis">
      <article className="dash-kpi surface"><div><p>Today’s cash in</p><strong style={{ color: '#11764F' }}>{fmt(cashToday, business.currency)}</strong><small>Payments collected today</small></div><span style={{ color: '#168356', background: 'rgba(36,157,111,.13)' }}><Banknote size={18} /></span></article>
      <article className="dash-kpi surface"><div><p>Today’s total sales</p><strong>{fmt(accountingSummary.todaySales, business.currency)}</strong><small>Recorded sales today</small></div><span style={{ color: '#2563EB', background: 'rgba(37,99,235,.12)' }}><ShoppingCart size={18} /></span></article>
      <article className="dash-kpi surface"><div><p>Pending credit</p><strong style={{ color: '#B76A13' }}>{fmt(creditBalance ?? pendingSales.reduce((sum, item) => sum + item.balance, 0), business.currency)}</strong><small>{pendingSales.length} recent unpaid sale{pendingSales.length === 1 ? '' : 's'}</small></div><span style={{ color: '#B76A13', background: 'rgba(217,119,6,.12)' }}><CreditCard size={18} /></span></article>
      <article className="dash-kpi surface"><div><p>Low stock items</p><strong style={{ color: '#C4424E' }}>{lowCount} items</strong><small><Link to="/app/inventory" className="dash-text-link">Restock <ArrowRight size={12} /></Link></small></div><span style={{ color: '#C4424E', background: 'rgba(196,66,78,.12)' }}><TriangleAlert size={18} /></span></article>
    </div>

    <div className="dash-grid dash-grid-main">
      <section className="dash-panel surface dash-sales-chart">
        <div className="dash-panel-head"><div><h2>Sales & cash flow overview</h2><p>Sales recorded and payments collected</p></div><div className="dash-range-pills">{([{ value: 7, label: '7 Days' }, { value: 30, label: '30 Days' }, { value: 365, label: 'This Year' }] as const).map(item => <button key={item.value} className={range === item.value ? 'active' : ''} onClick={() => setRange(item.value)}>{item.label}</button>)}</div></div>
        <div className="dash-chart-wrap">{createElement('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Sales and cash collected trend' }, createElement('defs', null, createElement('linearGradient', { id: 'dash-sales-fill', x1: '0', x2: '0', y1: '0', y2: '1' }, createElement('stop', { offset: '0', stopColor: '#2563EB', stopOpacity: '.2' }), createElement('stop', { offset: '1', stopColor: '#2563EB', stopOpacity: '0' })), createElement('linearGradient', { id: 'dash-cash-fill', x1: '0', x2: '0', y1: '0', y2: '1' }, createElement('stop', { offset: '0', stopColor: '#37B981', stopOpacity: '.16' }), createElement('stop', { offset: '1', stopColor: '#37B981', stopOpacity: '0' }))), salesCurve ? createElement('path', { d: `${salesCurve} L 100 100 L 0 100 Z`, fill: 'url(#dash-sales-fill)' }) : null, cashCurve ? createElement('path', { d: `${cashCurve} L 100 100 L 0 100 Z`, fill: 'url(#dash-cash-fill)' }) : null, salesCurve ? createElement('path', { d: salesCurve, fill: 'none', stroke: '#2563EB', strokeWidth: '2.2', vectorEffect: 'non-scaling-stroke', strokeLinecap: 'round' }) : null, cashCurve ? createElement('path', { d: cashCurve, fill: 'none', stroke: '#37B981', strokeWidth: '2.2', vectorEffect: 'non-scaling-stroke', strokeLinecap: 'round' }) : null, ...salesValues.map((value, index) => createElement('circle', { key: `sale-${index}`, cx: index * 100 / Math.max(salesValues.length - 1, 1), cy: 88 - Math.max(0, value) / maxValue * 66, r: '1.25', fill: '#fff', stroke: '#2563EB', strokeWidth: '1', vectorEffect: 'non-scaling-stroke' })))}</div>

        <div className="dash-chart-days">{chartBuckets.map((bucket, index) => <span key={`${bucket.label}-${index}`}>{bucket.label}</span>)}</div>
        <div className="dash-chart-legend"><span><i className="sales-dot"/>Total sales</span><span><i className="cash-dot"/>Cash collected</span></div>
      </section>

      <section className="dash-panel surface dash-top-products"><div className="dash-panel-head"><div><h2>Top selling products</h2><p>Best sellers by units sold</p></div><Link className="dash-text-link" to="/app/products">View all <ArrowRight size={13}/></Link></div>
        {topProducts.length ? topProducts.map(product => <div className="dash-top-row" key={product.product_id}><div className="dash-top-meta"><strong>{product.name}</strong><span>{Number(product.quantity_sold).toLocaleString()} sold · {fmt(Number(product.revenue ?? 0), business.currency)}</span></div><div className="dash-top-track"><i style={{ width: `${Math.max(5, Number(product.quantity_sold) / Math.max(1, Number(topProducts[0]?.quantity_sold)) * 100)}%` }} /></div></div>) : <p className="dash-empty">Sales will show your best sellers here.</p>}
      </section>
    </div>

    <div className="dash-grid dash-grid-lower">
      <section className="dash-panel surface dash-credit"><div className="dash-panel-head"><div><h2>Pending credit payments</h2><p>Outstanding customer balances</p></div><Link className="dash-text-link" to="/app/sales">View all <ArrowRight size={13}/></Link></div>
        {pendingSales.slice(0, 4).map(({ sale, balance }) => <div className="dash-credit-row" key={sale.id}><span className="activity-mark"><CreditCard size={15}/></span><div className="dash-credit-info"><b>{sale.customer}</b><small>Balance: {fmt(balance, business.currency)}</small></div><span className={`badge ${sale.paid ? 'badge-warn' : 'badge-info'}`}>{sale.paid ? 'Partial' : 'Credit'}</span><button className="btn-ghost dash-collect" onClick={() => showCollect(sale)}>Collect</button></div>)}
        {!pendingSales.length && <p className="dash-empty">No outstanding customer balances.</p>}
      </section>
      <section className="dash-panel surface dash-low-stock"><div className="dash-panel-head"><div><h2>Low stock alerts</h2><p>{lowCount} products need attention</p></div><Link className="dash-text-link" to="/app/inventory">Manage inventory <ArrowRight size={13}/></Link></div>
        {lowProducts.length ? lowProducts.map(product => <div className="dash-low-row" key={product.id}><span className="activity-mark"><Boxes size={15}/></span><div className="dash-credit-info"><b>{product.name}</b><small>{product.qty} {product.unit} left · reorder at {product.threshold}</small></div><span className={`badge ${product.qty === 0 ? 'badge-bad' : 'badge-warn'}`}>{stockStatus(product)}</span><Link className="dash-restock" to={`/app/inventory?q=${encodeURIComponent(product.name)}`} aria-label={`Restock ${product.name}`} title="Open inventory"><RotateCcw size={15}/></Link></div>) : <p className="dash-empty">All products are above their reorder thresholds.</p>}
      </section>
    </div>

    {collectSale && <Modal title={`Collect payment · ${collectSale.customer}`} onClose={() => setCollectSale(null)}><form onSubmit={savePayment}><p className="mb-3 text-sm" style={{ color: 'var(--muted)' }}>Outstanding balance: <strong>{fmt(Math.max(0, collectSale.amount - (collectSale.paid ?? 0)), business.currency)}</strong></p><Field label="Amount received"><input autoFocus type="number" min="0.01" max={Math.max(0, collectSale.amount - (collectSale.paid ?? 0))} step="0.01" className="input" style={{ paddingLeft: '.8rem' }} value={collectAmount} onChange={event => setCollectAmount(event.target.value)} required /></Field><div className="flex justify-end gap-2 mt-5"><button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => setCollectSale(null)}><X size={14}/> Cancel</button><button disabled={savingPayment} className="grad-btn px-5 py-2 text-sm">{savingPayment ? 'Saving…' : 'Record payment'}</button></div></form></Modal>}
  </div>
}

import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { Plus, Pencil, Trash2, Eye } from 'lucide-react'
import { useApp } from '../context/app-context'
import { fmt, stockStatus } from '../lib/data'
import type { Product } from '../lib/types'
import { Modal, SearchBox, EmptyState, Field } from '../components/ui'

const badge = (p: Product) => p.qty === 0 ? 'badge-bad' : p.qty <= p.threshold ? 'badge-warn' : 'badge-ok'
const empty: Product = { id: '', name: '', sku: '', category: 'Electronics', qty: 0, unit: 'pcs', cost: 0, price: 0, threshold: 10, supplier: '' }

function ProductForm({ initial, onClose }: { initial: Product; onClose: () => void }) {
  const { addProduct, updateProduct, suppliers, showToast, products, business } = useApp()
  const [f, setF] = useState(initial); const [err, setErr] = useState('')
  const set = (k: keyof Product, v: string | number) => setF(x => ({ ...x, [k]: v }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!f.name.trim() || !f.sku.trim()) { setErr('Product name and SKU are required.'); return }
    if (f.price < 0 || f.cost < 0 || f.qty < 0) { setErr('Quantities and prices cannot be negative.'); return }
    if (products.some(p => p.id !== initial.id && p.sku.trim().toLowerCase() === f.sku.trim().toLowerCase())) { setErr('A product with this SKU already exists.'); showToast('A product with this SKU already exists.'); return }
    const ok = initial.id ? await updateProduct(f) : await addProduct({ ...f, id: '' })
    if (!ok) return
    showToast(initial.id ? 'Product updated.' : 'Product added to catalogue.')
    onClose()
  }
  return (
    <Modal title={initial.id ? 'Edit product' : 'Add product'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {err && <p className="field-err mb-2" role="alert">{err}</p>}
        <div className="grid sm:grid-cols-2 gap-x-4">
          <Field label="Product name"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Wireless Keyboard" /></Field>
          <Field label="SKU"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.sku} onChange={e => set('sku', e.target.value)} placeholder="ACC-200" /></Field>
          <Field label="Category"><select className="input" style={{ paddingLeft: '.8rem' }} value={f.category} onChange={e => set('category', e.target.value)}>{['Electronics', 'Accessories', 'Furniture', 'Stationery', 'Home', 'Clothing', 'Other'].map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Supplier"><select className="input" style={{ paddingLeft: '.8rem' }} value={f.supplier} onChange={e => set('supplier', e.target.value)}><option value="">Select supplier…</option>{suppliers.map(s => <option key={s.id}>{s.name}</option>)}</select></Field>
          <Field label="Quantity available"><input type="number" min={0} className="input" style={{ paddingLeft: '.8rem' }} value={f.qty} onChange={e => set('qty', +e.target.value)} /></Field>
          <Field label="Unit"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.unit} onChange={e => set('unit', e.target.value)} /></Field>
          <Field label={`Unit cost (${business.currency})`}><input type="number" min={0} className="input" style={{ paddingLeft: '.8rem' }} value={f.cost} onChange={e => set('cost', +e.target.value)} /></Field>
          <Field label={`Selling price (${business.currency})`}><input type="number" min={0} className="input" style={{ paddingLeft: '.8rem' }} value={f.price} onChange={e => set('price', +e.target.value)} /></Field>
          <Field label="Low-stock threshold"><input type="number" min={0} className="input" style={{ paddingLeft: '.8rem' }} value={f.threshold} onChange={e => set('threshold', +e.target.value)} /></Field>
        </div>
        <div className="flex gap-2 justify-end mt-5">
          <button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={onClose}>Cancel</button>
          <button className="grad-btn px-5 py-2 text-sm">{initial.id ? 'Save changes' : 'Add product'}</button>
        </div>
      </form>
    </Modal>
  )
}

function useFiltered() {
  const { products } = useApp()
  const [params] = useSearchParams()
  const [q, setQ] = useState(params.get('q') || ''); const [cat, setCat] = useState('All'); const [stat, setStat] = useState('All')
  useEffect(() => { setQ(params.get('q') || '') }, [params])
  const cats = ['All', ...new Set(products.map(p => p.category))]
  const rows = products.filter(p =>
    (cat === 'All' || p.category === cat) &&
    (stat === 'All' || stockStatus(p) === stat) &&
    (p.name + p.sku + p.category).toLowerCase().includes(q.toLowerCase()))
  return { q, setQ, cat, setCat, stat, setStat, cats, rows }
}
const Filters = ({ q, setQ, cat, setCat, stat, setStat, cats, ph }: ReturnType<typeof useFiltered> & { ph: string }) => (
  <div className="flex flex-wrap gap-2 mb-4">
    <SearchBox value={q} onChange={setQ} placeholder={ph} />
    <select value={cat} onChange={e => setCat(e.target.value)} className="input" style={{ width: 170, paddingLeft: '.8rem' }} aria-label="Category filter">{cats.map(c => <option key={c}>{c}</option>)}</select>
    <select value={stat} onChange={e => setStat(e.target.value)} className="input" style={{ width: 165, paddingLeft: '.8rem' }} aria-label="Stock status filter">{['All', 'In stock', 'Low stock', 'Out of stock'].map(s => <option key={s}>{s}</option>)}</select>
  </div>
)

export function Inventory() {
  const { products, business, purchases, sales } = useApp()
  const f = useFiltered(); const [view, setView] = useState<Product | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const stockVal = products.reduce((a, p) => a + p.qty * p.cost, 0)
  return (
    <div className="fade-up">
      <Head title="Inventory" sub="Stock levels across all products and branches." action={<button className="grad-btn px-4 py-2 text-sm" onClick={() => setFormOpen(true)}><Plus size={16} /> Add product</button>} />
      <div className="grid sm:grid-cols-3 gap-4 mb-4">
        {[['Total products', products.length], ['Stock value', fmt(stockVal, business.currency)], ['Need restocking', products.filter(p => p.qty <= p.threshold).length]].map(([l, v]) => (
          <div key={l as string} className="surface p-4"><p className="text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>{l}</p><p className="text-xl font-extrabold mt-1">{v}</p></div>
        ))}
      </div>
      <section className="surface p-5">
        <Filters {...f} ph="Search products, SKU…" />
        {f.rows.length === 0 ? <EmptyState title="No products match" text="Try a different search or filter — or add a new product." action={<button className="grad-btn px-4 py-2 text-sm" onClick={() => setFormOpen(true)}><Plus size={15} /> Add product</button>} /> : (
          <div className="scroll-x"><table><thead><tr><th>#</th><th>Product name</th><th>SKU</th><th>Category</th><th>Qty available</th><th>Unit cost</th><th>Selling price</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{f.rows.map((p, i) => <tr key={p.id}><td>{i + 1}</td><td className="font-semibold">{p.name}</td><td>{p.sku}</td><td>{p.category}</td><td>{p.qty} {p.unit}</td><td>{fmt(p.cost, business.currency)}</td><td className="font-bold">{fmt(p.price, business.currency)}</td><td><span className={'badge ' + badge(p)}>{stockStatus(p)}</span></td>
              <td><button className="p-1.5" style={{ background: 'none', border: 0, color: 'var(--violet)' }} aria-label={`View ${p.name}`} onClick={() => setView(p)}><Eye size={16} /></button></td></tr>)}</tbody></table></div>)}
        <p className="text-xs mt-3" style={{ color: 'var(--muted)' }}>Showing {f.rows.length} of {products.length} items</p>
      </section>
      {formOpen && <ProductForm initial={empty} onClose={() => setFormOpen(false)} />}
      {view && <ProductDetail p={view} onClose={() => setView(null)} purchases={purchases} sales={sales} />}
    </div>
  )
}

export function Products() {
  const { products, deleteProduct, showToast, business } = useApp()
  const f = useFiltered(); const [form, setForm] = useState<Product | null>(null); const [confirm, setConfirm] = useState<Product | null>(null)
  return (
    <div className="fade-up">
      <Head title="Products" sub="Manage your product catalogue, prices and reorder thresholds." action={<button className="grad-btn px-4 py-2 text-sm" onClick={() => setForm(empty)}><Plus size={16} /> Add product</button>} />
      <section className="surface p-5">
        <Filters {...f} ph="Search products…" />
        {f.rows.length === 0 ? <EmptyState title="No products yet" text="Your catalogue is empty. Add your first product to start tracking stock." action={<button className="grad-btn px-4 py-2 text-sm" onClick={() => setForm(empty)}><Plus size={15} /> Add product</button>} /> : (
          <div className="scroll-x"><table><thead><tr><th>#</th><th>Product name</th><th>Category</th><th>Stock</th><th>Price</th><th>Threshold</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{f.rows.map((p, i) => <tr key={p.id}><td>{i + 1}</td><td className="font-semibold">{p.name}<span className="block text-[11px] font-normal" style={{ color: 'var(--muted)' }}>{p.sku}</span></td><td>{p.category}</td><td>{p.qty} {p.unit}</td><td className="font-bold">{fmt(p.price, business.currency)}</td><td>{p.threshold}</td><td><span className={'badge ' + badge(p)}>{stockStatus(p)}</span></td>
              <td className="whitespace-nowrap"><button className="p-1.5" style={{ background: 'none', border: 0, color: 'var(--violet)' }} aria-label={`Edit ${p.name}`} onClick={() => setForm(p)}><Pencil size={16} /></button>
                <button className="p-1.5" style={{ background: 'none', border: 0, color: 'var(--danger)' }} aria-label={`Delete ${p.name}`} onClick={() => setConfirm(p)}><Trash2 size={16} /></button></td></tr>)}</tbody></table></div>)}
        <p className="text-xs mt-3" style={{ color: 'var(--muted)' }}>Showing {f.rows.length} of {products.length} products</p>
      </section>
      {form && <ProductForm initial={form} onClose={() => setForm(null)} />}
      {confirm && <Modal danger title="Delete product?" onClose={() => setConfirm(null)}>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>“{confirm.name}” will be archived on the server and removed from the catalogue.</p>
        <div className="flex gap-2 justify-end mt-5"><button className="btn-ghost px-4 py-2 text-sm" onClick={() => setConfirm(null)}>Cancel</button>
          <button className="px-5 py-2 text-sm font-bold text-white rounded-[10px]" style={{ background: '#DC2626', border: 0 }} onClick={async () => { const ok = await deleteProduct(confirm.id); if (ok) { showToast('Product deleted.'); setConfirm(null) } }}>Delete</button></div>
      </Modal>}
      <p className="text-xs mt-3" style={{ color: 'var(--muted)' }}>Tip: thresholds drive the low-stock alerts on the Dashboard and in Inventory. <Link to="/app/inventory" className="font-bold" style={{ color: 'var(--violet)' }}>View inventory →</Link></p>
    </div>
  )
}

function ProductDetail({ p, onClose, purchases, sales }: { p: Product; onClose: () => void; purchases: ReturnType<typeof useApp>['purchases']; sales: ReturnType<typeof useApp>['sales'] }) {
  const { business } = useApp()
  const margin = p.price ? Math.round(((p.price - p.cost) / p.price) * 100) : 0
  const hist = [
    ...purchases.filter(x => x.supplier === p.supplier).map(x => ({ d: x.date, t: `Purchase from ${x.supplier}`, a: fmt(x.amount, business.currency) })),
    ...sales.slice(0, 2).map(x => ({ d: x.date, t: `Sold to ${x.customer}`, a: fmt(x.amount, business.currency) })),
  ].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5)
  return (
    <Modal title={p.name} onClose={onClose}>
      <div className="flex gap-2 flex-wrap mb-4"><span className="badge badge-grey">{p.sku}</span><span className="badge badge-info">{p.category}</span><span className={'badge ' + badge(p)}>{stockStatus(p)}</span></div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        {[['Quantity available', `${p.qty} ${p.unit}`], ['Unit cost', fmt(p.cost, business.currency)], ['Selling price', fmt(p.price, business.currency)], ['Gross margin', `${margin}%`], ['Stock value', fmt(p.qty * p.cost, business.currency)], ['Supplier', p.supplier || '—'], ['Reorder threshold', `${p.threshold} ${p.unit}`]].map(([l, v]) => (
          <div key={l} className="rounded-xl p-3" style={{ background: 'var(--surface2)', border: '1px solid var(--line)' }}><p className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>{l}</p><p className="font-bold mt-0.5">{v}</p></div>
        ))}
      </div>
      <h3 className="font-bold mt-5 mb-2 text-sm">Recent history</h3>
      {hist.map((h, i) => <div key={i} className="flex justify-between text-sm py-2" style={{ borderTop: '1px solid var(--line)' }}><span>{h.t}<span className="block text-[11px]" style={{ color: 'var(--muted)' }}>{h.d}</span></span><strong>{h.a}</strong></div>)}
    </Modal>
  )
}

export function Head({ title, sub, action }: { title: string; sub: string; action?: React.ReactNode }) {
  return <div className="flex flex-wrap items-end justify-between gap-3 mb-5"><div><h1 className="text-2xl font-extrabold tracking-tight">{title}</h1><p className="text-sm" style={{ color: 'var(--muted)' }}>{sub}</p></div>{action}</div>
}

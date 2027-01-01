import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { Plus, Pencil, Trash2, Eye, Download, Package, TriangleAlert, CircleAlert, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react'
import { useApp } from '../context/app-context'
import { fmt, stockStatus } from '../lib/data'
import type { Product } from '../lib/types'
import { Modal, SearchBox, EmptyState, Field } from '../components/ui'

const badge = (p: Product) => p.qty === 0 ? 'badge-bad' : p.qty <= p.threshold ? 'badge-warn' : 'badge-ok'
const empty: Product = { id: '', name: '', sku: '', category: 'Electronics', qty: 0, unit: 'pcs', cost: 0, price: 0, threshold: 10, supplier: '' }
const PAGE_SIZE = 10

function exportInventory(rows: Product[]) {
  const data = [['Product', 'SKU', 'Category', 'Buying price', 'Selling price', 'Stock level', 'Status'], ...rows.map(p => [p.name, p.sku, p.category, String(p.cost), String(p.price), `${p.qty} ${p.unit}`, stockStatus(p)])]
  const csv = data.map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'inventory.csv'; document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 100)
}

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
  <div className="flex flex-wrap items-center gap-2">
    <SearchBox value={q} onChange={setQ} placeholder={ph} />
    <select value={cat} onChange={e => setCat(e.target.value)} className="input" style={{ width: 170, paddingLeft: '.8rem' }} aria-label="Category filter">{cats.map(c => <option key={c} value={c}>{c === 'All' ? 'All categories' : c}</option>)}</select>
    <div className="ml-auto flex flex-wrap gap-1 rounded-full p-1" style={{ background: 'rgba(255,255,255,.58)', border: '1px solid var(--line)' }} aria-label="Stock status filter">
      {['All', 'In stock', 'Low stock', 'Out of stock'].map(s => <button key={s} className={'chip ' + (stat === s ? 'on' : '')} onClick={() => setStat(s)}>{s}</button>)}
    </div>
  </div>
)

export function Inventory() {
  const { products, business, purchases, sales, updateProduct, showToast } = useApp()
  const f = useFiltered(); const [view, setView] = useState<Product | null>(null)
  const [edit, setEdit] = useState<Product | null>(null); const [restock, setRestock] = useState<Product | null>(null)
  const [restockQty, setRestockQty] = useState(''); const [page, setPage] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const stockVal = products.reduce((a, p) => a + p.qty * p.cost, 0)
  const lowStock = products.filter(p => p.qty > 0 && p.qty <= p.threshold).length
  const outOfStock = products.filter(p => p.qty === 0).length
  const pageCount = Math.max(1, Math.ceil(f.rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const visibleRows = f.rows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)
  const saveRestock = async (e: FormEvent) => {
    e.preventDefault(); if (!restock) return
    const quantity = Number(restockQty)
    if (!Number.isFinite(quantity) || quantity <= 0) { showToast('Enter a positive quantity to add.'); return }
    if (await updateProduct({ ...restock, qty: restock.qty + quantity })) { showToast(`${restock.name} stock updated.`); setRestock(null); setRestockQty('') }
  }
  return (
    <div className="fade-up">
      <Head title="Inventory" sub="Manage stock levels, unit pricing, and low-stock alerts in real time." action={<div className="flex flex-wrap gap-2"><button className="btn-ghost px-4 py-2 text-sm" onClick={() => exportInventory(f.rows)}><Download size={15} /> Export CSV</button><button className="grad-btn px-4 py-2 text-sm" onClick={() => setFormOpen(true)}><Plus size={16} /> Add new item</button></div>} />
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
        {[
          { label: 'Total products', value: `${products.length.toLocaleString()} items`, color: 'var(--ink)', icon: Package },
          { label: 'Total stock value', value: fmt(stockVal, business.currency), color: '#11764F', icon: Package },
          { label: 'Low stock alerts', value: `${lowStock} items`, color: '#B76A13', icon: TriangleAlert },
          { label: 'Out of stock', value: `${outOfStock} items`, color: '#C4424E', icon: CircleAlert },
        ].map(card => <div key={card.label} className="surface p-4"><div className="flex items-center justify-between"><p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>{card.label}</p><card.icon size={17} style={{ color: card.color }} /></div><p className="mt-2 text-xl font-extrabold" style={{ color: card.color }}>{card.value}</p></div>)}
      </div>
      <section className="surface overflow-hidden">
        <div className="p-4" style={{ borderBottom: '1px solid var(--line)' }}>
        <Filters {...f} ph="Search products, SKU…" />
        </div>
        {f.rows.length === 0 ? <div className="p-5"><EmptyState title="No products match" text="Try a different search or filter — or add a new product." action={<button className="grad-btn px-4 py-2 text-sm" onClick={() => setFormOpen(true)}><Plus size={15} /> Add product</button>} /></div> : (
          <div className="scroll-x"><table><thead><tr><th>Product name</th><th>SKU</th><th>Category</th><th>Buying price</th><th>Selling price</th><th>Stock level</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
            <tbody>{visibleRows.map(p => <tr key={p.id}><td className="font-semibold"><span className="mr-2 inline-grid h-8 w-8 place-items-center rounded-lg align-middle" style={{ background: 'var(--surface2)', color: 'var(--violet)' }}><Package size={15} /></span>{p.name}</td><td>{p.sku}</td><td>{p.category}</td><td>{fmt(p.cost, business.currency)}</td><td className="font-semibold">{fmt(p.price, business.currency)}</td><td>{p.qty.toLocaleString()} {p.unit}</td><td><span className={'badge ' + badge(p)}>{stockStatus(p)}</span></td>
              <td className="whitespace-nowrap text-right"><button className="p-1.5" style={{ background: 'none', border: 0, color: 'var(--muted)' }} aria-label={`View ${p.name}`} title="View details" onClick={() => setView(p)}><Eye size={15} /></button><button className="p-1.5" style={{ background: 'none', border: 0, color: 'var(--violet)' }} aria-label={`Edit ${p.name}`} title="Edit item" onClick={() => setEdit(p)}><Pencil size={15} /></button><button className="p-1.5" style={{ background: 'none', border: 0, color: 'var(--ok)' }} aria-label={`Add stock to ${p.name}`} title="Add stock" onClick={() => { setRestock(p); setRestockQty('') }}><RotateCcw size={15} /></button></td></tr>)}</tbody></table></div>)}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs" style={{ color: 'var(--muted)', borderTop: '1px solid var(--line)' }}><span>Showing {f.rows.length ? currentPage * PAGE_SIZE + 1 : 0}–{Math.min((currentPage + 1) * PAGE_SIZE, f.rows.length)} of {f.rows.length} items</span><div className="flex gap-2"><button className="btn-ghost px-3 py-1.5 text-xs" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={14} /> Previous</button><button className="btn-ghost px-3 py-1.5 text-xs" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Next <ChevronRight size={14} /></button></div></div>
      </section>
      {formOpen && <ProductForm initial={empty} onClose={() => setFormOpen(false)} />}
      {edit && <ProductForm initial={edit} onClose={() => setEdit(null)} />}
      {restock && <Modal title={`Add stock · ${restock.name}`} onClose={() => setRestock(null)}><form onSubmit={saveRestock}><p className="mb-4 text-sm" style={{ color: 'var(--muted)' }}>Current stock: {restock.qty} {restock.unit}</p><Field label={`Quantity to add (${restock.unit})`}><input autoFocus type="number" min="0.001" step="0.001" className="input" style={{ paddingLeft: '.8rem' }} value={restockQty} onChange={e => setRestockQty(e.target.value)} required /></Field><div className="flex justify-end gap-2 mt-5"><button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => setRestock(null)}>Cancel</button><button className="grad-btn px-5 py-2 text-sm">Update stock</button></div></form></Modal>}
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

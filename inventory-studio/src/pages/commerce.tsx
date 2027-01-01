import { useState, type FormEvent } from 'react'
import { Plus, Eye, Mail, Phone, Pencil, Banknote } from 'lucide-react'
import { useApp } from '../context/app-context'
import { fmt } from '../lib/data'
import { Head } from './inventory'
import { Modal, SearchBox, EmptyState, Field } from '../components/ui'

const payBadge = (s: string) => s === 'Paid' ? 'badge-ok' : s === 'Pending' ? 'badge-warn' : 'badge-info'
// Credit sale = still owed (Pending/Partial, or sold on Credit). Anything Paid on a real method is a cash sale.
const isCreditSale = (s: { status: string; method: string }) => s.method === 'Credit' || s.status !== 'Paid'
// Local ISO date (not toISOString slicing, which can shift the day by timezone).
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export function Sales() {
  const { sales, customers, products, business, addSale, updateSale, showToast } = useApp()
  const [q, setQ] = useState(''); const [st, setSt] = useState('All'); const [open, setOpen] = useState(false)
  const [view, setView] = useState<typeof sales[0] | null>(null)
  const [edit, setEdit] = useState<typeof sales[0] | null>(null)
  const [ef, setEf] = useState({ date: '', status: 'Paid' as typeof sales[0]['status'], method: 'Cash', paymentAmount: '' })
  const openEdit = (s: typeof sales[0]) => { setEdit(s); setEf({ date: s.date, status: s.status, method: s.method, paymentAmount: '' }); setView(null) }
  const editBalance = edit ? Math.max(0, edit.amount - (edit.paid ?? 0)) : 0
  const requestedPayment = ef.paymentAmount.trim() === '' ? (ef.status === 'Paid' ? editBalance : ef.status === 'Partial' ? Math.round(editBalance / 2 * 100) / 100 : 0) : Number(ef.paymentAmount)
  const willSettle = !!edit && ef.status === 'Paid' && isCreditSale(edit) && requestedPayment >= editBalance
  const submitEdit = async (e: FormEvent) => { e.preventDefault(); if (!edit) return
    const enteredAmount = ef.paymentAmount.trim() === '' ? undefined : Number(ef.paymentAmount)
    if (enteredAmount !== undefined && (!Number.isFinite(enteredAmount) || enteredAmount < 0 || enteredAmount > Math.max(0, edit.amount - (edit.paid ?? 0)))) { showToast('Enter an amount from zero up to the outstanding balance.'); return }
    const ok = await updateSale({ ...edit, date: ef.date, status: ef.status, method: ef.method }, enteredAmount)
    if (!ok) return
    showToast(willSettle ? `Credit sale settled — now a cash sale: ${fmt(edit.amount, business.currency)} paid by ${edit.customer}.` : 'Sale updated.')
    setEdit(null) }
  const rows = sales.filter(s => (st === 'All' || s.status === st) && (s.customer + s.id).toLowerCase().includes(q.toLowerCase()))
  const total = sales.reduce((a, s) => a + s.amount, 0)
  const [f, setF] = useState({ customer: customers[0]?.name || '', product: products[0]?.id || '', qty: 1, date: today(), status: 'Paid' as 'Paid' | 'Pending' | 'Partial', method: 'Mobile money', paymentAmount: '' })
  const prod = products.find(p => p.id === f.product)
  const openSale = () => { if (products.length === 0) { showToast('Add a product first — there is nothing to sell yet.'); return } setF(v => ({ ...v, customer: customers.find(c => c.name === v.customer)?.name || customers[0]?.name || '', product: products.find(p => p.id === v.product)?.id || products[0]?.id || v.product })); setOpen(true) }
  const submit = async (e: FormEvent) => { e.preventDefault(); if (!prod) { showToast('Add a product first — there is nothing to sell yet.'); return } if (!f.customer.trim()) { showToast('Enter a customer name.'); return }
    if (f.qty > prod.qty) { showToast(`Only ${prod.qty} ${prod.unit} in stock.`); return }
    const amount = f.qty * prod.price
    const enteredAmount = f.paymentAmount.trim() === '' ? undefined : Number(f.paymentAmount)
    const defaultPayment = f.status === 'Paid' ? amount : f.status === 'Partial' ? Math.round(amount / 2 * 100) / 100 : 0
    const paymentAmount = enteredAmount ?? defaultPayment
    if (!Number.isFinite(paymentAmount) || paymentAmount < 0 || paymentAmount > amount) { showToast('Payment amount must be between zero and the sale total.'); return }
    const ok = await addSale({ id: '', date: f.date, customer: f.customer, items: f.qty, amount, status: f.status, method: f.method, paid: paymentAmount }, prod.id, f.qty)
    if (!ok) return
    showToast(`Sale recorded: ${fmt(amount, business.currency)} — stock updated.`); setOpen(false) }
  return (
    <div className="fade-up">
      <Head title="Sales" sub="Find your recent transactions and record new sales." action={<button className="grad-btn px-4 py-2 text-sm" onClick={openSale}><Plus size={16} /> New sale</button>} />
      <div className="grid sm:grid-cols-3 gap-4 mb-4">
        {[['Total sales', fmt(total, business.currency), `${sales.filter(s => s.status === 'Paid').length} paid in full`], ['Transactions', sales.length, `${sales.filter(s => s.status === 'Paid').length} paid`], ['Customers', customers.length, 'active']].map(([l, v, d]) => (
          <div key={l} className="surface p-4"><p className="text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>{l}</p><p className="text-xl font-extrabold mt-1">{v}</p><p className="text-[11px] font-bold mt-1" style={{ color: 'var(--ok)' }}>{d}</p></div>))}
      </div>
      <section className="surface p-5">
        <div className="flex flex-wrap gap-2 mb-4"><SearchBox value={q} onChange={setQ} placeholder="Search sales…" />
          <div className="flex gap-1.5 flex-wrap">{['All', 'Paid', 'Pending', 'Partial'].map(s => <button key={s} className={'chip ' + (st === s ? 'on' : '')} onClick={() => setSt(s)}>{s}</button>)}</div></div>
        {rows.length === 0 ? <EmptyState title="No sales found" text="No transactions match your search. Record a new sale to get started." /> : (
          <div className="scroll-x"><table><thead><tr><th>#</th><th>Date</th><th>Customer</th><th>Items</th><th>Amount</th><th>Method</th><th>Status</th><th></th></tr></thead>
            <tbody>{rows.map((s, i) => <tr key={s.id}><td>{i + 1}</td><td>{s.date}</td><td className="font-semibold">{s.customer}</td><td>{s.items}</td><td className="font-bold">{fmt(s.amount, business.currency)}</td><td>{s.method}</td><td><span className={'badge ' + payBadge(s.status)}>{s.status}</span></td>
              <td><div className="flex items-center gap-1 justify-end">
                <button className="p-1.5" style={{ background: 'none', border: 0, color: 'var(--violet)' }} aria-label="View sale" onClick={() => setView(s)}><Eye size={16} /></button>
                <button className="btn-ghost px-2.5 py-1.5 text-xs font-bold" aria-label={`Edit sale ${s.id.toUpperCase()} — update payment`} onClick={() => openEdit(s)}><Pencil size={13} /> Edit</button>
              </div></td></tr>)}</tbody></table></div>)}
      </section>
      {open && <Modal title="New sale" onClose={() => setOpen(false)}><form onSubmit={submit}>
        <div className="grid sm:grid-cols-2 gap-x-4">
          <Field label="Customer"><input className="input" style={{ paddingLeft: '.8rem' }} list="sale-customers" placeholder="Select or enter a name" value={f.customer} onChange={e => setF({ ...f, customer: e.target.value })} /><datalist id="sale-customers">{customers.map(c => <option key={c.id} value={c.name} />)}</datalist></Field>
          <Field label="Product"><select className="input" style={{ paddingLeft: '.8rem' }} value={f.product} onChange={e => setF({ ...f, product: e.target.value })}>{products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.qty} in stock)</option>)}</select></Field>
          <Field label="Quantity"><input type="number" min={1} className="input" style={{ paddingLeft: '.8rem' }} value={f.qty} onChange={e => setF({ ...f, qty: +e.target.value })} /></Field>
          <Field label="Date"><input type="date" className="input" style={{ paddingLeft: '.8rem' }} value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Payment status"><select className="input" style={{ paddingLeft: '.8rem' }} value={f.status} onChange={e => setF({ ...f, status: e.target.value as never })}>{['Paid', 'Pending', 'Partial'].map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Payment method"><select className="input" style={{ paddingLeft: '.8rem' }} value={f.method} onChange={e => setF({ ...f, method: e.target.value })}>{['Mobile money', 'Bank transfer', 'Card', 'Cash', 'Credit'].map(s => <option key={s}>{s}</option>)}</select></Field>
          {f.status !== 'Pending' && <Field label="Amount received (optional)"><input type="number" min="0" max={prod ? f.qty * prod.price : undefined} step="0.01" className="input" style={{ paddingLeft: '.8rem' }} placeholder={prod ? String(f.status === 'Paid' ? f.qty * prod.price : Math.round(f.qty * prod.price / 2 * 100) / 100) : '0'} value={f.paymentAmount} onChange={e => setF({ ...f, paymentAmount: e.target.value })} /><span className="text-[11px]" style={{ color: 'var(--muted)' }}>Leave blank to use the suggested {f.status === 'Paid' ? 'full' : 'half'} payment.</span></Field>}
        </div>
        {prod && <p className="text-sm font-bold mt-3">Total: {fmt(f.qty * prod.price, business.currency)} <span className="font-normal" style={{ color: 'var(--muted)' }}>({fmt(prod.price, business.currency)} × {f.qty})</span></p>}
        <div className="flex gap-2 justify-end mt-5"><button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => setOpen(false)}>Cancel</button><button className="grad-btn px-5 py-2 text-sm">Record sale</button></div>
      </form></Modal>}
      {view && <Modal title={`Sale ${view.id.toUpperCase()}`} onClose={() => setView(null)}>
        <div className="text-sm space-y-2">{[['Date', view.date], ['Customer', view.customer], ['Items', String(view.items)], ['Sale type', isCreditSale(view) ? 'Credit sale' : 'Cash sale'], ['Method', view.method], ['Amount', fmt(view.amount, business.currency)]].map(([l, v]) => <div key={l} className="flex justify-between py-2" style={{ borderTop: '1px solid var(--line)' }}><span style={{ color: 'var(--muted)' }}>{l}</span><strong>{v}</strong></div>)}
        <div className="flex items-center justify-between mt-3"><span className={'badge ' + payBadge(view.status)}>{view.status}</span>
        <button type="button" className="btn-ghost px-3 py-1.5 text-xs font-bold" onClick={() => openEdit(view)}><Pencil size={13} /> Edit payment</button></div></div>
      </Modal>}
      {edit && <Modal title={`Edit sale ${edit.id.toUpperCase()}`} onClose={() => setEdit(null)}><form onSubmit={submitEdit}>
        <div className="text-sm space-y-2 mb-1">
          <div className="flex justify-between py-2"><span style={{ color: 'var(--muted)' }}>Customer</span><strong>{edit.customer}</strong></div>
          <div className="flex justify-between py-2" style={{ borderTop: '1px solid var(--line)' }}><span style={{ color: 'var(--muted)' }}>Items · Amount</span><strong>{edit.items} · {fmt(edit.amount, business.currency)}</strong></div>
          <div className="flex justify-between items-center py-2" style={{ borderTop: '1px solid var(--line)' }}><span style={{ color: 'var(--muted)' }}>Current type</span><span className={'badge ' + (isCreditSale(edit) ? 'badge-warn' : 'badge-ok')}>{isCreditSale(edit) ? 'Credit sale' : 'Cash sale'}</span></div>
        </div>
        <div className="grid sm:grid-cols-2 gap-x-4">
          <Field label="Date"><input type="date" className="input" style={{ paddingLeft: '.8rem' }} value={ef.date} onChange={e => setEf({ ...ef, date: e.target.value })} /></Field>
          <Field label="Payment status"><select className="input" style={{ paddingLeft: '.8rem' }} value={ef.status} onChange={e => { const v = e.target.value as typeof ef.status; setEf(f => ({ ...f, status: v, method: v === 'Paid' && f.method === 'Credit' ? 'Cash' : f.method })) }}>{['Paid', 'Pending', 'Partial'].map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Payment method"><select className="input" style={{ paddingLeft: '.8rem' }} value={ef.method} onChange={e => setEf({ ...ef, method: e.target.value })}>{['Cash', 'Mobile money', 'Bank transfer', 'Card', 'Credit'].map(s => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Payment amount (optional)"><input type="number" min="0" max={Math.max(0, edit.amount - (edit.paid ?? 0))} step="0.01" className="input" style={{ paddingLeft: '.8rem' }} value={ef.paymentAmount} onChange={e => setEf({ ...ef, paymentAmount: e.target.value })} placeholder={String(Math.max(0, edit.amount - (edit.paid ?? 0)))} /><span className="text-[11px]" style={{ color: 'var(--muted)' }}>Outstanding: {fmt(Math.max(0, edit.amount - (edit.paid ?? 0)), business.currency)}. Leave blank to auto-fill the full balance for Paid or half for Partial.</span></Field>
        </div>
        {willSettle
          ? <p className="flex gap-2 text-sm mt-4 p-3 rounded-xl" style={{ background: 'var(--surface2)', border: '1px solid var(--line)' }}><Banknote size={16} style={{ color: 'var(--ok)', flex: 'none', marginTop: 2 }} /><span><strong>Customer has paid.</strong> Saving will transform this credit sale into a <strong>cash sale</strong> (Paid · {ef.method === 'Credit' ? 'Cash' : ef.method}) and remove <strong>{fmt(edit.amount, business.currency)}</strong> from {edit.customer}’s outstanding balance.</span></p>
          : isCreditSale(edit)
            ? <p className="text-sm mt-4 p-3 rounded-xl" style={{ background: 'var(--surface2)', border: '1px solid var(--line)', color: 'var(--muted)' }}>{isCreditSale({ ...edit, ...ef }) ? `${fmt(edit.amount, business.currency)} remains outstanding from ${edit.customer}. Mark the status as Paid when the creditor has paid.` : ''}</p>
            : <p className="text-sm mt-4" style={{ color: 'var(--muted)' }}>This is a cash sale. Change the status back to Pending or Partial if payment is reversed.</p>}
        <div className="flex gap-2 justify-end mt-5"><button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => setEdit(null)}>Cancel</button><button className="grad-btn px-5 py-2 text-sm"><Pencil size={14} /> Save changes</button></div>
      </form></Modal>}
    </div>
  )
}

export function Purchases() {
  const { purchases, suppliers, products, business, addPurchase, showToast } = useApp()
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false)
  const rows = purchases.filter(p => (p.supplier + p.id).toLowerCase().includes(q.toLowerCase()))
  const [f, setF] = useState({ supplier: suppliers[0]?.name || '', product: products[0]?.id || '', qty: 10, date: today(), status: 'Paid' as 'Paid' | 'Pending' | 'Partial', paymentAmount: '' })
  const prod = products.find(p => p.id === f.product)
  const openPurchase = () => { if (products.length === 0) { showToast('Add a product first — purchases receive stock into a product.'); return } setF(v => ({ ...v, supplier: suppliers.find(s => s.name === v.supplier)?.name || suppliers[0]?.name || '', product: products.find(p => p.id === v.product)?.id || products[0]?.id || v.product })); setOpen(true) }
  const submit = async (e: FormEvent) => { e.preventDefault(); if (!prod) { showToast('Add a product first — purchases receive stock into a product.'); return } if (!f.supplier.trim()) { showToast('Enter a supplier name.'); return }
    const amount = f.qty * prod.cost
    const enteredAmount = f.paymentAmount.trim() === '' ? undefined : Number(f.paymentAmount)
    const defaultPayment = f.status === 'Paid' ? amount : f.status === 'Partial' ? Math.round(amount / 2 * 100) / 100 : 0
    const paymentAmount = enteredAmount ?? defaultPayment
    if (!Number.isFinite(paymentAmount) || paymentAmount < 0 || paymentAmount > amount) { showToast('Payment amount must be between zero and the purchase total.'); return }
    const ok = await addPurchase({ id: '', date: f.date, supplier: f.supplier, items: f.qty, amount, status: f.status, paid: paymentAmount }, prod.id, f.qty)
    if (!ok) return
    showToast(`Purchase recorded: ${fmt(amount, business.currency)} — stock received.`); setOpen(false) }
  return (
    <div className="fade-up">
      <Head title="Purchases" sub="Stock purchases from suppliers, quantities and payment status." action={<button className="grad-btn px-4 py-2 text-sm" onClick={openPurchase}><Plus size={16} /> New purchase</button>} />
      <div className="grid sm:grid-cols-3 gap-4 mb-4">
        {[['Total purchases', fmt(purchases.reduce((a, p) => a + p.amount, 0), business.currency)], ['Orders', purchases.length], ['Not yet received', fmt(purchases.filter(p => p.status !== 'Paid').reduce((a, p) => a + p.amount, 0), business.currency)]].map(([l, v]) => (
          <div key={l as string} className="surface p-4"><p className="text-[12px] font-semibold" style={{ color: 'var(--muted)' }}>{l}</p><p className="text-xl font-extrabold mt-1">{v}</p></div>))}
      </div>
      <section className="surface p-5">
        <div className="mb-4 max-w-sm"><SearchBox value={q} onChange={setQ} placeholder="Search purchases or supplier…" /></div>
        {rows.length === 0 ? <EmptyState title="No purchases found" text="Record a purchase to receive stock into inventory." /> : (
          <div className="scroll-x"><table><thead><tr><th>#</th><th>Date</th><th>Supplier</th><th>Items</th><th>Cost</th><th>Status</th></tr></thead>
            <tbody>{rows.map((p, i) => <tr key={p.id}><td>{i + 1}</td><td>{p.date}</td><td className="font-semibold">{p.supplier}</td><td>{p.items}</td><td className="font-bold">{fmt(p.amount, business.currency)}</td><td><span className={'badge ' + payBadge(p.status)}>{p.status}</span></td></tr>)}</tbody></table></div>)}
      </section>
      {open && <Modal title="New purchase" onClose={() => setOpen(false)}><form onSubmit={submit}>
        <div className="grid sm:grid-cols-2 gap-x-4">
          <Field label="Supplier"><input className="input" style={{ paddingLeft: '.8rem' }} list="purchase-suppliers" placeholder="Select or enter a name" value={f.supplier} onChange={e => setF({ ...f, supplier: e.target.value })} /><datalist id="purchase-suppliers">{suppliers.map(s => <option key={s.id} value={s.name} />)}</datalist></Field>
          <Field label="Product received"><select className="input" style={{ paddingLeft: '.8rem' }} value={f.product} onChange={e => setF({ ...f, product: e.target.value })}>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Quantity"><input type="number" min={1} className="input" style={{ paddingLeft: '.8rem' }} value={f.qty} onChange={e => setF({ ...f, qty: +e.target.value })} /></Field>
          <Field label="Date"><input type="date" className="input" style={{ paddingLeft: '.8rem' }} value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Payment status"><select className="input" style={{ paddingLeft: '.8rem' }} value={f.status} onChange={e => setF({ ...f, status: e.target.value as never })}>{['Paid', 'Pending', 'Partial'].map(s => <option key={s}>{s}</option>)}</select></Field>
          {f.status !== 'Pending' && <Field label="Amount paid (optional)"><input type="number" min="0" max={prod ? f.qty * prod.cost : undefined} step="0.01" className="input" style={{ paddingLeft: '.8rem' }} value={f.paymentAmount} onChange={e => setF({ ...f, paymentAmount: e.target.value })} placeholder={prod ? String(f.status === 'Paid' ? f.qty * prod.cost : Math.round(f.qty * prod.cost / 2 * 100) / 100) : '0'} /><span className="text-[11px]" style={{ color: 'var(--muted)' }}>Leave blank to use the suggested {f.status === 'Paid' ? 'full' : 'half'} payment.</span></Field>}
        </div>
        {prod && <p className="text-sm font-bold mt-3">Total cost: {fmt(f.qty * prod.cost, business.currency)} <span className="font-normal" style={{ color: 'var(--muted)' }}>({fmt(prod.cost, business.currency)} × {f.qty})</span></p>}
        <div className="flex gap-2 justify-end mt-5"><button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => setOpen(false)}>Cancel</button><button className="grad-btn px-5 py-2 text-sm">Record purchase</button></div>
      </form></Modal>}
    </div>
  )
}

export function Customers() {
  const { customers, sales, business, addCustomer, showToast } = useApp()
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const [view, setView] = useState<typeof customers[0] | null>(null)
  const [f, setF] = useState({ name: '', email: '', phone: '', location: '' }); const [err, setErr] = useState('')
  const rows = customers.filter(c => (c.name + c.email + c.location).toLowerCase().includes(q.toLowerCase()))
  const submit = async (e: FormEvent) => { e.preventDefault()
    if (!f.name.trim() || !f.email.includes('@')) { setErr('Name and a valid email are required.'); return }
    const ok = await addCustomer({ id: '', ...f, balance: 0, spent: 0, orders: 0 })
    if (!ok) return
    showToast('Customer added.'); setOpen(false) }
  return (
    <div className="fade-up">
      <Head title="Customers" sub="Contact details, purchase history and outstanding balances." action={<button className="grad-btn px-4 py-2 text-sm" onClick={() => setOpen(true)}><Plus size={16} /> Add customer</button>} />
      <section className="surface p-5">
        <div className="mb-4 max-w-sm"><SearchBox value={q} onChange={setQ} placeholder="Search customers…" /></div>
        {rows.length === 0 ? <EmptyState title="No customers yet" text="Add your first customer to start recording sales against them." action={<button className="grad-btn px-4 py-2 text-sm" onClick={() => setOpen(true)}><Plus size={15} /> Add customer</button>} /> : (
          <div className="scroll-x"><table><thead><tr><th>Customer</th><th>Contact</th><th>Location</th><th>Orders</th><th>Total spent</th><th>Balance owed</th><th></th></tr></thead>
            <tbody>{rows.map(c => <tr key={c.id}><td className="font-semibold"><span className="inline-grid place-items-center w-8 h-8 rounded-full text-[11px] font-bold text-white mr-2" style={{ background: 'var(--grad)' }}>{c.name.split(' ').map(w => w[0]).slice(0, 2).join('')}</span>{c.name}</td>
              <td><span className="flex items-center gap-1 text-[13px]"><Mail size={12} />{c.email}</span><span className="flex items-center gap-1 text-[13px]" style={{ color: 'var(--muted)' }}><Phone size={12} />{c.phone}</span></td>
              <td>{c.location}</td><td>{c.orders}</td><td className="font-bold">{fmt(c.spent, business.currency)}</td>
              <td>{c.balance > 0 ? <span className="badge badge-warn">{fmt(c.balance, business.currency)}</span> : <span style={{ color: 'var(--ok)' }}>Settled</span>}</td>
              <td><button className="p-1.5" style={{ background: 'none', border: 0, color: 'var(--violet)' }} aria-label={`View ${c.name}`} onClick={() => setView(c)}><Eye size={16} /></button></td></tr>)}</tbody></table></div>)}
      </section>
      {open && <Modal title="Add customer" onClose={() => setOpen(false)}><form onSubmit={submit} noValidate>
        {err && <p className="field-err" role="alert">{err}</p>}
        <Field label="Full name"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
        <div className="grid sm:grid-cols-2 gap-x-4"><Field label="Phone"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Location"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.location} onChange={e => setF({ ...f, location: e.target.value })} /></Field></div>
        <div className="flex gap-2 justify-end mt-5"><button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => setOpen(false)}>Cancel</button><button className="grad-btn px-5 py-2 text-sm">Add customer</button></div>
      </form></Modal>}
      {view && <Modal title={view.name} onClose={() => setView(null)}>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>{view.email} · {view.phone} · {view.location}</p>
        <div className="grid grid-cols-3 gap-3 mt-4">{[[ 'Orders', view.orders], ['Total spent', fmt(view.spent, business.currency)], ['Balance owed', fmt(view.balance, business.currency)]].map(([l, v]) => <div key={l as string} className="rounded-xl p-3 text-center" style={{ background: 'var(--surface2)', border: '1px solid var(--line)' }}><p className="text-[11px]" style={{ color: 'var(--muted)' }}>{l}</p><p className="font-extrabold text-sm mt-1">{v}</p></div>)}</div>
        <h3 className="font-bold text-sm mt-5 mb-2">Purchase history</h3>
        {sales.filter(s => s.customer === view.name).length === 0 ? <p className="text-sm" style={{ color: 'var(--muted)' }}>No sales recorded for this customer yet.</p> :
          sales.filter(s => s.customer === view.name).map(s => <div key={s.id} className="flex justify-between text-sm py-2" style={{ borderTop: '1px solid var(--line)' }}><span>{s.date} · {s.items} items</span><strong>{fmt(s.amount, business.currency)}</strong></div>)}
      </Modal>}
    </div>
  )
}

export function Suppliers() {
  const { suppliers, purchases, business, addSupplier, showToast } = useApp()
  const [q, setQ] = useState(''); const [open, setOpen] = useState(false); const [view, setView] = useState<typeof suppliers[0] | null>(null)
  const [f, setF] = useState({ name: '', contact: '', email: '', phone: '' }); const [err, setErr] = useState('')
  const rows = suppliers.filter(s => (s.name + s.contact).toLowerCase().includes(q.toLowerCase()))
  const submit = async (e: FormEvent) => { e.preventDefault()
    if (!f.name.trim() || !f.email.includes('@')) { setErr('Supplier name and a valid email are required.'); return }
    const ok = await addSupplier({ id: '', ...f, balance: 0, orders: 0, since: '' })
    if (!ok) return
    showToast('Supplier added.'); setOpen(false) }
  return (
    <div className="fade-up">
      <Head title="Suppliers" sub="Supplier directory, purchase history and amounts owed." action={<button className="grad-btn px-4 py-2 text-sm" onClick={() => setOpen(true)}><Plus size={16} /> Add supplier</button>} />
      <section className="surface p-5">
        <div className="mb-4 max-w-sm"><SearchBox value={q} onChange={setQ} placeholder="Search suppliers…" /></div>
        {rows.length === 0 ? <EmptyState title="No suppliers yet" text="Add a supplier so you can record purchases against them." action={<button className="grad-btn px-4 py-2 text-sm" onClick={() => setOpen(true)}><Plus size={15} /> Add supplier</button>} /> : (
          <div className="scroll-x"><table><thead><tr><th>Supplier</th><th>Contact person</th><th>Phone</th><th>Orders</th><th>Since</th><th>Balance owed</th><th></th></tr></thead>
            <tbody>{rows.map(s => <tr key={s.id}><td className="font-semibold">{s.name}<span className="block text-[11px] font-normal" style={{ color: 'var(--muted)' }}>{s.email}</span></td><td>{s.contact}</td><td>{s.phone}</td><td>{s.orders}</td><td>{s.since}</td>
              <td>{s.balance > 0 ? <span className="badge badge-warn">{fmt(s.balance, business.currency)}</span> : <span style={{ color: 'var(--ok)' }}>Settled</span>}</td>
              <td><button className="p-1.5" style={{ background: 'none', border: 0, color: 'var(--violet)' }} aria-label={`View ${s.name}`} onClick={() => setView(s)}><Eye size={16} /></button></td></tr>)}</tbody></table></div>)}
      </section>
      {open && <Modal title="Add supplier" onClose={() => setOpen(false)}><form onSubmit={submit} noValidate>
        {err && <p className="field-err" role="alert">{err}</p>}
        <Field label="Supplier name"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <div className="grid sm:grid-cols-2 gap-x-4">
          <Field label="Contact person"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.contact} onChange={e => setF({ ...f, contact: e.target.value })} /></Field>
          <Field label="Email"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Phone"><input className="input" style={{ paddingLeft: '.8rem' }} value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field>
        </div>
        <div className="flex gap-2 justify-end mt-5"><button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => setOpen(false)}>Cancel</button><button className="grad-btn px-5 py-2 text-sm">Add supplier</button></div>
      </form></Modal>}
      {view && <Modal title={view.name} onClose={() => setView(null)}>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>{view.contact} · {view.email} · {view.phone}</p>
        <h3 className="font-bold text-sm mt-4 mb-2">Purchase history</h3>
        {purchases.filter(p => p.supplier === view.name).length === 0 ? <p className="text-sm" style={{ color: 'var(--muted)' }}>No purchases recorded for this supplier yet.</p> :
          purchases.filter(p => p.supplier === view.name).map(p => <div key={p.id} className="flex justify-between text-sm py-2" style={{ borderTop: '1px solid var(--line)' }}><span>{p.date} · {p.items} items</span><strong>{fmt(p.amount, business.currency)}</strong></div>)}
      </Modal>}
    </div>
  )
}

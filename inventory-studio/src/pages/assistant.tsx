import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Loader2, Sparkles, AlertCircle, RotateCcw } from 'lucide-react'
import { useApp } from '../context/app-context'
import { fmt, isOpex } from '../lib/data'

interface Msg { role: 'user' | 'ai'; text: string; demo?: boolean; error?: boolean }
const SUGGESTIONS = ['What are my top-selling products?', 'Which products need restocking?', 'How much did my business spend this month?', 'Explain my profit and loss.', 'Who owes me money right now?']

export function Assistant() {
  const { products, sales, purchases, txs, customers, business } = useApp()
  const [msgs, setMsgs] = useState<Msg[]>([{ role: 'ai', demo: true, text: `Hello — I’m your AI accounting assistant for ${business.name}. I can explain your stock, sales and spend from the records in this workspace. Ask me a suggested question below.` }])
  const [input, setInput] = useState(''); const [loading, setLoading] = useState(false); const [failOnce, setFailOnce] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, loading])

  const answer = (qRaw: string): string => {
    const q = qRaw.toLowerCase(); const cur = business.currency
    if (q.includes('top') || q.includes('best') || q.includes('selling')) {
      const byQty = [...products].sort((a, b) => b.qty * b.price - a.qty * a.price).slice(0, 3)
      return `By stock value moved, your strongest lines in the demo records are:\n${byQty.map((p, i) => `${i + 1}. ${p.name} — ${fmt(p.qty * p.price, cur)} at retail (${p.qty} units on hand)`).join('\n')}\n\nThis is a demonstration answer computed from the prototype data, not a live AI model.`
    }
    if (q.includes('restock') || q.includes('low') || q.includes('need')) {
      const low = products.filter(p => p.qty <= p.threshold)
      return low.length ? `${low.length} product(s) are at or below their reorder threshold:\n${low.map(p => `• ${p.name} — ${p.qty} ${p.unit} left (threshold ${p.threshold})`).join('\n')}\n\nConsider a purchase order for ${low[0].name} first. (Demo data.)`
        : 'Nothing is below its reorder threshold right now — every product is comfortably stocked. (Demo data.)'
    }
    if (q.includes('spend') || q.includes('spent') || q.includes('expense')) {
      const exp = txs.filter(isOpex).reduce((a, t) => a + t.amount, 0)
      const pur = purchases.reduce((a, p) => a + p.amount, 0)
      return `Operating expenses recorded total ${fmt(exp, cur)} (rent, salaries, transport). Separately, stock purchases total ${fmt(pur, cur)} across ${purchases.length} orders — purchases build inventory, so they are not counted as operating expenses. (Demo data — not a live bank feed.)`
    }
    if (q.includes('profit') || q.includes('loss') || q.includes('p&l')) {
      const inc = txs.filter(t => t.type === 'Income').reduce((a, t) => a + t.amount, 0)
      const exp = txs.filter(isOpex).reduce((a, t) => a + t.amount, 0)
      const cogs = Math.round(inc * 0.58); const gross = inc - cogs
      return `Here’s the simplified picture from the demo ledger:\n• Revenue recorded: ${fmt(inc, cur)}\n• Estimated cost of goods sold (58% of revenue): ${fmt(cogs, cur)}\n• Gross profit: ${fmt(gross, cur)}\n• Operating expenses (rent, salaries, transport): ${fmt(exp, cur)}\n• Indicative net profit: ${fmt(gross - exp, cur)}\n\nStock purchases are excluded from operating expenses because they build inventory (an asset). A real profit & loss needs cost-of-goods-sold from the backend ledger — this explanation is illustrative.`
    }
    if (q.includes('owe') || q.includes('balance') || q.includes('receivable')) {
      const debtors = customers.filter(c => c.balance > 0)
      return debtors.length ? `Customers who currently owe ${business.name}:\n${debtors.map(c => `• ${c.name} — ${fmt(c.balance, cur)}`).join('\n')}\nTotal outstanding: ${fmt(debtors.reduce((a, c) => a + c.balance, 0), cur)}. (Demo data.)`
        : 'No customer balances are outstanding in the demo data.'
    }
    if (q.includes('sale') || q.includes('revenue')) {
      return `Recorded sales total ${fmt(sales.reduce((a, s) => a + s.amount, 0), cur)} across ${sales.length} transactions (${sales.filter(s => s.status === 'Paid').length} paid). Most recent: ${sales[0] ? `${sales[0].customer}, ${fmt(sales[0].amount, cur)}` : '—'}. (Demo data.)`
    }
    return `I can help with stock, sales, spending, balances and profit & loss for ${business.name} — using the records currently in this prototype. Try one of the suggested questions below.\n\n(Demonstration assistant: answers are computed locally from demo data and clearly labelled. It is not a live AI service.)`
  }

  const send = (text: string) => {
    const t = text.trim(); if (!t || loading) return
    setMsgs(m => [...m, { role: 'user', text: t }]); setInput(''); setLoading(true)
    setTimeout(() => {
      setLoading(false)
      if (!failOnce && t.toLowerCase().includes('error')) { setFailOnce(true); setMsgs(m => [...m, { role: 'ai', error: true, demo: true, text: 'Something went wrong while preparing that answer. Your records were not affected — please try again.' }]); return }
      setMsgs(m => [...m, { role: 'ai', demo: true, text: answer(t) }])
    }, 900)
  }

  return (
    <div className="fade-up max-w-3xl mx-auto">
      <div className="text-center mb-5">
        <span className="inline-grid place-items-center w-16 h-16 rounded-3xl text-white mb-3" style={{ background: 'var(--grad)', boxShadow: '0 14px 30px rgba(232,85,110,.35)' }}><Bot size={32} /></span>
        <h1 className="text-2xl font-extrabold tracking-tight">Your AI Accounting Assistant</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>Answers from verified business records — in this prototype, from clearly labelled demo data.</p>
        <span className="badge badge-warn mt-2 inline-block">DEMO MODE — not a live AI service</span>
      </div>

      <section className="surface p-4 md:p-5" aria-label="Conversation">
        <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
          {msgs.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className="max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-line"
                style={m.role === 'user' ? { background: 'var(--grad)', color: '#fff', borderBottomRightRadius: 6 } : { background: m.error ? 'var(--bad-bg)' : 'var(--surface2)', border: '1px solid var(--line)', borderBottomLeftRadius: 6, color: m.error ? 'var(--bad-text)' : 'var(--ink)' }}>
                {m.error && <AlertCircle size={15} style={{ display: 'inline', marginRight: 6, verticalAlign: -2 }} />}
                {m.text}
                {m.demo && m.role === 'ai' && <span className="block text-[10px] font-bold mt-2 opacity-60">DEMONSTRATION RESPONSE · computed from local demo records</span>}
              </div>
            </div>
          ))}
          {loading && <div className="flex"><div className="px-4 py-3 rounded-2xl text-sm flex items-center gap-2" style={{ background: 'var(--surface2)', border: '1px solid var(--line)' }}><Loader2 size={15} className="animate-spin" /> Checking your records…</div></div>}
          <div ref={endRef} />
        </div>

        <div className="flex flex-wrap gap-1.5 mt-4">
          {SUGGESTIONS.map(s => <button key={s} onClick={() => send(s)} className="chip hover:opacity-80" disabled={loading}>{s}</button>)}
        </div>
        <form onSubmit={e => { e.preventDefault(); send(input) }} className="flex gap-2 mt-4">
          <input value={input} onChange={e => setInput(e.target.value)} placeholder="Type your question…" aria-label="Ask the assistant" className="input" style={{ paddingLeft: '.9rem' }} />
          <button className="grad-btn px-4" aria-label="Send message" disabled={loading || !input.trim()}><Send size={17} /></button>
          <button type="button" className="btn-ghost px-3" aria-label="Clear conversation" onClick={() => setMsgs([{ role: 'ai', demo: true, text: 'Conversation cleared. How can I help?' }])}><RotateCcw size={16} /></button>
        </form>
        <p className="text-[11px] mt-3 flex items-center gap-1" style={{ color: 'var(--muted)' }}><Sparkles size={12} /> In the production app, answers will be grounded in verified FastAPI/PostgreSQL records with citations.</p>
      </section>
    </div>
  )
}

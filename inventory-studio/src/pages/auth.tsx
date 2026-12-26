import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { User, Mail, Lock, ArrowRight, Building2, Briefcase, Globe, Coins, CheckCircle2, Loader2, ArrowLeft, Info, Check, MoreHorizontal, Package } from 'lucide-react'
import { AuthShell } from '../components/AuthShell'
import { Field, PasswordInput, GoogleG, Modal } from '../components/ui'
import { useApp } from '../context/app-context'
import { APP_NAME } from '../config'
import { countries, currencies, businessTypes } from '../lib/data'
import type { Business } from '../lib/types'

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)

function GoogleButton() {
  const [open, setOpen] = useState(false)
  return (<>
    <button type="button" onClick={() => setOpen(true)} className="btn-ghost w-full py-2.5 text-sm shadow-sm">
      <GoogleG /> Continue with Google
    </button>
    {open && <Modal title="Google authentication" onClose={() => setOpen(false)}>
      <p className="text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
        Google sign-in is not available on the backend yet. Please use
        email and password instead — your password is sent only to the
        backend API and is never stored in the browser.
      </p>
      <div className="flex gap-2 mt-5 justify-end">
        <button className="btn-ghost px-4 py-2 text-sm" onClick={() => setOpen(false)}>Got it</button>
      </div>
    </Modal>}
  </>)
}
const OrDivider = () => (
  <div className="flex items-center gap-3 my-4" aria-hidden="true">
    <span className="flex-1 h-px" style={{ background: 'var(--line)' }} />
    <span className="text-xs" style={{ color: 'var(--muted)' }}>or</span>
    <span className="flex-1 h-px" style={{ background: 'var(--line)' }} />
  </div>
)

/* ---------- SPLASH ---------- */
export function Splash() {
  const nav = useNavigate()
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = setTimeout(() => nav('/welcome', { replace: true }), reduce ? 350 : 1800)
    return () => clearTimeout(t)
  }, [nav])
  return (
    <main className="splash-screen relative flex min-h-[100svh] items-center justify-center overflow-hidden text-center" style={{ color: '#F3F4F4' }}>
      <div aria-hidden="true" className="splash-glow absolute inset-0 pointer-events-none" />
      <div className="splash-brand relative z-10 flex flex-col items-center px-6">
        <div aria-hidden="true" className="splash-orb" />
        <h1 className="mt-5 text-[1.05rem] font-semibold tracking-tight">{APP_NAME}</h1>
        <p className="mt-1 text-[10px] tracking-wide" style={{ color: 'rgba(243,244,244,.58)' }}>Inventory your business, in one place.</p>
      </div>
      <div aria-hidden="true" className="splash-progress absolute bottom-[12vh] left-1/2 h-[2px] w-28 -translate-x-1/2 overflow-hidden rounded-full">
        <div className="splash-progress-fill h-full rounded-full" />
      </div>
    </main>
  )
}

/* ---------- WELCOME ---------- */
export function Welcome() {
  return (
    <main className="welcome-page relative min-h-[100svh] overflow-hidden">
      <div aria-hidden="true" className="welcome-wash welcome-wash-top absolute pointer-events-none" />
      <div aria-hidden="true" className="welcome-wash welcome-wash-bottom absolute pointer-events-none" />
      <div className="welcome-layout relative z-10 mx-auto min-h-[100svh] w-full max-w-[1120px] px-4 sm:px-8 md:px-12">
        <section className="welcome-copy">
          <h1 className="welcome-title fade-up">Your business.<br />in better control.</h1>
          <p className="welcome-description fade-up" style={{ animationDelay: '100ms' }}>
            Understand your inventory, organize your business records, and make decisions with confidence.
          </p>
        </section>
        <WelcomeArt />
        <div className="welcome-actions fade-up" style={{ animationDelay: '220ms' }}>
          <Link to="/register" className="welcome-cta grad-btn w-full">Get started <ArrowRight size={17} /></Link>
          <p>Already have an account?{' '}<Link to="/login" className="font-semibold">Sign in</Link></p>
        </div>
      </div>
    </main>
  )
}

function WelcomeArt() {
  return (
    <div aria-hidden="true" className="welcome-art">
      <div className="growth-card art-card">
        <div className="growth-heading"><span>Monthly Growth</span><MoreHorizontal size={13} /></div>
        <strong>+28.4%</strong>
        <span className="growth-caption">vs. last month</span>
        <div className="chart-labels"><span>80K</span><span>50K</span><span>20K</span></div>
        <svg className="growth-chart" viewBox="0 0 220 92" preserveAspectRatio="none">
          <defs>
            <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff7e61" stopOpacity=".35"/><stop offset="1" stopColor="#ff7e61" stopOpacity=".02"/></linearGradient>
            <linearGradient id="chart-stroke" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#7651ff"/><stop offset=".72" stopColor="#c15be0"/><stop offset="1" stopColor="#ff765f"/></linearGradient>
          </defs>
          <path d="M0 75 C18 69 25 50 43 55 S70 67 88 53 111 20 130 31 153 46 169 37 194 28 220 4 V92 H0Z" fill="url(#chart-fill)" />
          <path d="M0 75 C18 69 25 50 43 55 S70 67 88 53 111 20 130 31 153 46 169 37 194 28 220 4" fill="none" stroke="url(#chart-stroke)" strokeWidth="3" strokeLinecap="round" />
          <circle cx="169" cy="37" r="4.5" fill="#a35cdb" stroke="white" strokeWidth="2"/><circle cx="220" cy="4" r="4.5" fill="#ff765f" stroke="white" strokeWidth="2"/>
          <path d="M0 24H220M0 52H220M0 80H220" stroke="#d8dce5" strokeWidth=".7" strokeDasharray="3 4" />
        </svg>
        <div className="chart-months"><span>Jun</span><span>Jul</span><span>Aug</span><span>Sep</span><span>Oct</span><span>Nov</span><span>Dec</span></div>
        <div className="growth-bars"><i/><i/><i/><i/><i/><i/><i/></div>
      </div>

      <svg className="growth-arrow" viewBox="0 0 190 110"><defs><linearGradient id="arrow-grad" x1="0" y1="1" x2="1" y2="0"><stop stopColor="#b484ff"/><stop offset="1" stopColor="#7447f5"/></linearGradient></defs><path d="M10 94 C72 80 113 51 165 8" fill="none" stroke="url(#arrow-grad)" strokeWidth="6" strokeLinecap="round" pathLength={100} className="draw-line"/><path d="M147 10 171 3 166 27Z" fill="#7447f5" className="arrow-tip"/></svg>

      <div className="orders-card art-card">
        <div className="card-heading"><strong>Orders &amp; Shipments</strong><span className="filter-tag">Filters</span><MoreHorizontal size={13}/></div>
        <div className="order-row"><div className="mini-product"><Package size={17}/></div><div className="order-pills"><span className="pill purple-pill">Ready to Ship / 84</span><span className="pill green-pill">In Stock</span><span className="pill neutral-pill">Delivered / 212</span></div></div>
      </div>

      <div className="checklist-card art-card">
        <div className="card-heading"><strong>Task Checklist</strong><MoreHorizontal size={13}/></div>
        <ul><li><span><Check size={8}/></span>Count warehouse audit</li><li><span><Check size={8}/></span>Reorder priority items</li><li><span><Check size={8}/></span>Verify supplier records</li></ul>
      </div>

      <div className="inventory-card art-card">
        <div className="card-heading"><strong>Inventory Overview</strong><MoreHorizontal size={13}/></div>
        <div className="inventory-subtitle">Stock Level Status</div>
        <div className="inventory-content"><div className="stock-photo"><Package size={24}/><span/><i/></div><div className="stock-details"><div><span>Total Stock:</span><b>14,820 items</b></div><div className="stock-meter"><i/></div><div><span>Low Stock Alert:</span><b>3</b></div><div className="stock-meter low"><i/></div></div></div>
      </div>
    </div>
  )
}
/* ---------- REGISTER ---------- */
export function Register() {
  const nav = useNavigate(); const { startRegistration } = useApp()
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [pw, setPw] = useState('')
  const [errs, setErrs] = useState<Record<string, string>>({})
  const submit = (e: FormEvent) => {
    e.preventDefault(); const er: Record<string, string> = {}
    if (name.trim().length < 2) er.name = 'Please enter your full name.'
    if (!emailOk(email)) er.email = 'Please enter a valid email address.'
    if (pw.length < 12) er.pw = 'Password must be at least 12 characters.'
    setErrs(er); if (Object.keys(er).length) return
    // Kept in memory only until Step 2 submits registration to the backend.
    startRegistration(name.trim(), email.trim(), pw)
    setPw('')
    nav('/setup')
  }
  return (
    <AuthShell step="Step 1 of 2">
      <h1 className="text-[1.35rem] font-bold text-center tracking-tight">Create your account</h1>
      <p className="text-center text-sm mt-1" style={{ color: 'var(--muted)' }}>Fill in the details to get started</p>
      <div className="mt-6"><GoogleButton /></div>
      <OrDivider />
      <form onSubmit={submit} noValidate>
        <Field label="Name" icon={<User size={16} />} error={errs.name}>
          <input className="input" placeholder="Full name" value={name} onChange={e => setName(e.target.value)} autoComplete="name" />
        </Field>
        <Field label="Email address" icon={<Mail size={16} />} error={errs.email}>
          <input className="input" placeholder="hello@app.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
        </Field>
        <Field label="Password" icon={<Lock size={16} />} error={errs.pw}>
          <PasswordInput placeholder="Enter password" value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" />
        </Field>
        <button className="grad-btn w-full py-3 text-sm mt-6">Create account</button>
      </form>
      <p className="text-center text-sm mt-4" style={{ color: 'var(--muted)' }}>Already have an account?{' '} <Link to="/login" className="font-bold" style={{ color: 'var(--violet)' }}>Sign in</Link></p>
      <p className="text-center text-[11px] mt-6 flex items-center justify-center gap-1" style={{ color: 'var(--muted)' }}><Info size={12} /> Your account is created on the secure backend when you finish Step 2.</p>
    </AuthShell>
  )
}

/* ---------- LOGIN ---------- */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function Login() {
  const nav = useNavigate(); const { login } = useApp()
  const [orgId, setOrgId] = useState(() => { try { return localStorage.getItem('is:orgId') || '' } catch { return '' } })
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('')
  const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); const er: Record<string, string> = {}
    if (!UUID_RE.test(orgId.trim())) er.org = 'Enter the Organization ID shown when your workspace was created.'
    if (!emailOk(email)) er.email = 'Please enter a valid email address.'
    if (!pw) er.pw = 'Please enter your password.'
    setErrs(er); if (Object.keys(er).length) return
    setBusy(true)
    const ok = await login(orgId, email, pw)
    setPw('')
    setBusy(false)
    if (ok) nav('/app/dashboard')
  }
  return (
    <AuthShell>
      <h1 className="text-[1.35rem] font-bold text-center tracking-tight">Welcome back!</h1>
      <p className="text-center text-sm mt-1" style={{ color: 'var(--muted)' }}>Sign in to access your business workspace.</p>
      <div className="mt-6"><GoogleButton /></div>
      <OrDivider />
      <form onSubmit={submit} noValidate>
        <Field label="Organization ID" icon={<Building2 size={16} />} error={errs.org}>
          <input className="input" placeholder="Shown when your workspace was created" value={orgId} onChange={e => setOrgId(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Email address" icon={<Mail size={16} />} error={errs.email}>
          <input className="input" placeholder="hello@app.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
        </Field>
        <Field label="Password" icon={<Lock size={16} />} error={errs.pw}>
          <PasswordInput placeholder="Enter password" value={pw} onChange={e => setPw(e.target.value)} autoComplete="current-password" />
        </Field>
        <div className="flex items-center justify-end mt-3 text-sm">
          <Link to="/forgot" className="font-semibold" style={{ color: 'var(--violet)' }}>Forgot password?</Link>
        </div>
        <button className="grad-btn w-full py-3 text-sm mt-5" disabled={busy}>{busy ? <><Loader2 size={16} className="animate-spin" /> Signing in…</> : 'Sign in'}</button>
      </form>
      <p className="text-center text-sm mt-4" style={{ color: 'var(--muted)' }}>Don’t have an account?{' '} <Link to="/register" className="font-bold" style={{ color: 'var(--violet)' }}>Create account</Link></p>
    </AuthShell>
  )
}

/* ---------- FORGOT ---------- */
export function Forgot() {
  const [email, setEmail] = useState(''); const [state, setState] = useState<'idle' | 'err' | 'sent'>('idle')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!emailOk(email)) { setState('err'); return }
    setState('sent')
  }
  return (
    <AuthShell>
      <h1 className="text-[1.35rem] font-bold text-center tracking-tight">Reset your password</h1>
      <p className="text-center text-sm mt-2 leading-relaxed" style={{ color: 'var(--muted)' }}>Password-reset emails are not available on the server yet. Ask your workspace administrator to update your password, then sign in with the new one.</p>
      {state === 'sent' ? (
        <div className="mt-7 text-center fade-up">
          <Info size={40} className="mx-auto" style={{ color: 'var(--violet)' }} />
          <p className="font-bold mt-3">No email was sent</p>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>The backend has no password-reset delivery yet, so nothing was sent to <strong>{email}</strong>. Please contact your workspace administrator.</p>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="mt-5">
          <Field label="Email address" icon={<Mail size={16} />} error={state === 'err' ? 'Please enter a valid email address.' : undefined}>
            <input className="input" placeholder="hello@app.com" value={email} onChange={e => { setEmail(e.target.value); setState('idle') }} inputMode="email" />
          </Field>
          <button className="grad-btn w-full py-3 text-sm mt-6">Send reset link</button>
        </form>
      )}
      <p className="text-center text-sm mt-5"><Link to="/login" className="font-bold inline-flex items-center gap-1" style={{ color: 'var(--violet)' }}><ArrowLeft size={14} /> Back to sign in</Link></p>
    </AuthShell>
  )
}

/* ---------- BUSINESS SETUP ---------- */
export function Setup() {
  const nav = useNavigate(); const { register } = useApp()
  const [form, setForm] = useState<Business>({ name: '', type: '', country: '', currency: '' })
  const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false)
  const set = (k: string, v: string) => setForm(f => k === 'country' ? { ...f, country: v, currency: currencies[v] || f.currency } : { ...f, [k]: v })
  const submit = async (e: FormEvent) => {
    e.preventDefault(); const er: Record<string, string> = {}
    if (!form.name.trim()) er.name = 'Business name is required.'
    if (!form.type) er.type = 'Select a business type.'
    if (!form.country) er.country = 'Select your country.'
    if (!form.currency.trim()) er.currency = 'Currency is required.'
    setErrs(er); if (Object.keys(er).length) return
    setBusy(true)
    const ok = await register({ ...form, name: form.name.trim() })
    setBusy(false)
    if (ok) nav('/complete')
  }
  const sel = () => <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-xs" style={{ color: 'var(--muted)' }}>▾</span>
  return (
    <AuthShell step="Step 2 of 2" wide>
      <h1 className="text-[1.5rem] font-extrabold tracking-tight">Tell us about your business.</h1>
      <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>This helps us tailor your experience.</p>
      <form onSubmit={submit} noValidate>
        <Field label="Business name" icon={<Building2 size={16} />} error={errs.name}>
          <input className="input" placeholder="e.g. Amina Hassan" value={form.name} onChange={e => set('name', e.target.value)} />
        </Field>
        <Field label="Business type" icon={<Briefcase size={16} />} error={errs.type}>
          <select className="input" value={form.type} onChange={e => set('type', e.target.value)}><option value="">Select business type</option>{businessTypes.map(t => <option key={t}>{t}</option>)}</select>{sel()}
        </Field>
        <Field label="Country" icon={<Globe size={16} />} error={errs.country}>
          <select className="input" value={form.country} onChange={e => set('country', e.target.value)}><option value="">Select country</option>{countries.map(c => <option key={c}>{c}</option>)}</select>{sel()}
        </Field>
        <Field label="Currency" icon={<Coins size={16} />} error={errs.currency}>
          <select className="input" value={form.currency} onChange={e => set('currency', e.target.value)}><option value="">Select currency</option>{[...new Set(Object.values(currencies))].map(c => <option key={c}>{c}</option>)}</select>{sel()}
        </Field>
        <div className="flex items-center justify-between mt-7 gap-3">
          <button type="button" className="btn-ghost px-4 py-2.5 text-sm" onClick={() => nav('/register')}><ArrowLeft size={15} /> Back</button>
          <button className="grad-btn px-6 py-2.5 text-sm" disabled={busy}>{busy ? <><Loader2 size={16} className="animate-spin" /> Creating workspace…</> : <>Finish setup <ArrowRight size={15} /></>}</button>
        </div>
      </form>
    </AuthShell>
  )
}

/* ---------- COMPLETE ---------- */
export function Complete() {
  const { business, organizationId } = useApp()
  return (
    <AuthShell>
      <div className="text-center pt-10 fade-up">
        <span className="inline-grid place-items-center w-20 h-20 rounded-full text-white mb-5" style={{ background: 'var(--grad)', boxShadow: '0 16px 34px rgba(232,85,110,.4)' }}><CheckCircle2 size={40} /></span>
        <h1 className="text-[1.6rem] font-extrabold tracking-tight leading-tight">Your business workspace is ready.</h1>
        <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>Everything is in place. Let’s get to work.</p>
        <p className="mt-5 inline-block surface px-4 py-2 text-sm font-bold">{business.name || 'Your business'}</p>
        <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>{[business.type, business.country, business.currency].filter(Boolean).join(' · ')}</p>
        {organizationId && <p className="text-xs mt-3" style={{ color: 'var(--muted)' }}>Your Organization ID (needed to sign in next time):<span className="block font-mono font-bold mt-1" style={{ color: 'var(--ink)' }}>{organizationId}</span></p>}
        <div className="mt-8"><Link to="/app/dashboard" className="grad-btn px-8 py-3 text-sm">Go to dashboard <ArrowRight size={16} /></Link></div>
      </div>
    </AuthShell>
  )
}

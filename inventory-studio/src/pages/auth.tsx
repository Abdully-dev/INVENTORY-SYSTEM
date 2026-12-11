import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { User, Mail, Lock, ArrowRight, Moon, Sun, Building2, Briefcase, Globe, Coins, CheckCircle2, Loader2, ArrowLeft, Info } from 'lucide-react'
import { AuthShell } from '../components/AuthShell'
import { Logo, Field, PasswordInput, GoogleG, Modal } from '../components/ui'
import { useApp } from '../context/app-context'
import { APP_NAME } from '../config'
import { countries, currencies, businessTypes } from '../lib/data'

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)

function GoogleButton() {
  const [open, setOpen] = useState(false)
  return (<>
    <button type="button" onClick={() => setOpen(true)} className="btn-ghost w-full py-2.5 text-sm shadow-sm">
      <GoogleG /> Continue with Google
    </button>
    {open && <Modal title="Google authentication" onClose={() => setOpen(false)}>
      <p className="text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
        Google sign-in is not connected yet. It will use a genuine OAuth flow verified by the FastAPI backend —
        this button does <strong>not</strong> sign you in or store any credentials. In the meantime, please use
        email and password, or explore the workspace with demo data.
      </p>
      <div className="flex gap-2 mt-5 justify-end">
        <button className="btn-ghost px-4 py-2 text-sm" onClick={() => setOpen(false)}>Got it</button>
        <Link to="/app/dashboard" className="grad-btn px-4 py-2 text-sm" onClick={() => setOpen(false)}>Explore demo</Link>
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
    <main className="relative min-h-screen overflow-hidden text-center"
      style={{ background: 'linear-gradient(135deg,#101315 0%,#171C1F 45%,#1E2529 75%,#293237 100%)', color: '#F3F4F4' }}>
      {/* subtle diagonal light sweep, as in the reference splash */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none"
        style={{ background: 'linear-gradient(115deg, transparent 30%, rgba(124,58,237,.28) 52%, rgba(230,75,122,.18) 68%, transparent 88%)' }} />
      <div className="absolute px-6" style={{ left: '34%', top: '36%' }}>
        <div aria-hidden="true" style={{ width: 60, height: 60, borderRadius: '50%', background: 'radial-gradient(circle at 34% 30%, #FFD9A0 0%, #FB923C 42%, #F0516B 100%)', boxShadow: '0 0 44px rgba(240,81,107,.55)', animation: 'floaty 2.4s ease-in-out infinite' }} />
        <h1 className="text-[1.2rem] font-bold mt-6 tracking-tight" style={{ marginLeft: -30 }}>{APP_NAME}</h1>
        <p className="text-[11px] mt-1" style={{ marginLeft: -30, color: 'rgba(243,244,244,.55)' }}>Inventory your business, in one place.</p>
      </div>
      <div className="absolute left-1/2 -translate-x-1/2 h-[3px] w-36 rounded-full overflow-hidden" style={{ bottom: '16vh', background: 'rgba(255,255,255,.14)' }}>
        <div style={{ height: '100%', background: 'var(--grad)', animation: 'barload 1.5s ease forwards' }} />
      </div>
    </main>
  )
}

/* ---------- WELCOME ---------- */
export function Welcome() {
  const { theme, toggleTheme } = useApp()
  return (
    <main className="relative min-h-screen overflow-hidden" style={{ background: 'var(--ivory)' }}>
      <div aria-hidden="true" className="absolute pointer-events-none" style={{ top: '-30vh', right: '-10vw', width: 'min(520px,90vw)', height: '88vh', borderRadius: '50%', background: 'linear-gradient(160deg,var(--oval1),var(--oval2))' }} />
      <div aria-hidden="true" className="absolute pointer-events-none" style={{ bottom: '-42vh', left: '-16vw', width: 'min(560px,90vw)', height: '88vh', borderRadius: '50%', background: 'linear-gradient(200deg,var(--oval-mid1),var(--oval-mid2))' }} />
      <div className="relative z-10 max-w-[1120px] mx-auto px-6 md:px-10 min-h-screen flex flex-col">
        <header className="flex items-center justify-between pt-5">
          <Logo size={20} />
          <button onClick={toggleTheme} aria-label="Toggle theme" className="p-2 rounded-full" style={{ background: 'var(--toggle-bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}>
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </header>
        <div className="flex-1 grid md:grid-cols-2 gap-8 items-center pb-10">
          <div className="fade-up pt-8 md:pt-0">
            <h1 className="text-[2.1rem] md:text-[2.8rem] leading-[1.12] font-extrabold tracking-tight">Your business.<br />in better control.</h1>
            <p className="mt-4 text-[14px] leading-relaxed max-w-[400px]" style={{ color: 'var(--muted)' }}>
              Understand your inventory, organize your business records and make better decisions — all from one workspace.
            </p>
            <div className="mt-12 w-[330px] max-w-full">
              <Link to="/register" className="grad-btn w-full py-3 text-[13px]">Get started <ArrowRight size={15} /></Link>
              <p className="text-center text-[12px] mt-3" style={{ color: 'var(--muted)' }}>Already have an account?{' '} <Link to="/login" className="font-bold" style={{ color: 'var(--violet)' }}>Sign in</Link></p>
            </div>
          </div>
          <div className="self-end pb-4"><WelcomeArt /></div>
        </div>
      </div>
    </main>
  )
}
function WelcomeArt() {
  const box = (size: number, extra: React.CSSProperties): React.CSSProperties => ({ width: size, height: size, background: 'linear-gradient(145deg,#D9A05B,#B97C3C)', borderRadius: 5, boxShadow: 'inset 0 0 0 2px rgba(120,72,20,.35), inset -14px 0 0 rgba(120,72,20,.14), inset 0 -12px 0 rgba(120,72,20,.14)', position: 'relative', ...extra })
  return (
    <div aria-hidden="true" className="relative hidden md:block fade-up" style={{ height: 430 }}>
      {/* rising bars */}
      <div className="absolute flex items-end gap-[10px]" style={{ right: 56, bottom: 112, height: 190 }}>
        {[52, 78, 64, 108, 138, 172].map((h, i) => (
          <div key={i} style={{ width: 34, height: h, borderRadius: '5px 5px 2px 2px', background: i === 5 ? 'linear-gradient(180deg,#F97316,#EA580C)' : `linear-gradient(180deg,#F6A545,#E8813A)`, boxShadow: 'inset 0 -10px 0 rgba(160,80,10,.18)' }} />
        ))}
      </div>
      {/* purple growth arrow */}
      <svg className="absolute" style={{ right: 34, bottom: 200 }} width="210" height="120" viewBox="0 0 210 120">
        <path d="M6 104 C 70 96, 120 60, 176 22" fill="none" stroke="#8B5CF6" strokeWidth="5" strokeLinecap="round" />
        <path d="M150 14 L184 12 L182 46" fill="none" stroke="#8B5CF6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {/* cardboard boxes */}
      <div className="absolute" style={{ left: 24, bottom: 112 }}><div style={box(66, {})} /><div style={box(54, { position: 'absolute', left: 60, top: -34 })} /><div style={box(48, { position: 'absolute', left: 18, top: -78 })} /></div>
      {/* clipboard with checklist */}
      <div className="absolute" style={{ right: 120, bottom: 18, width: 128, background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 10, padding: '14px 12px 12px', boxShadow: '0 18px 34px rgba(120,80,30,.18)', transform: 'rotate(-2deg)' }}>
        <div style={{ width: 44, height: 10, background: '#8A6A42', borderRadius: 5, margin: '-19px auto 10px' }} />
        {[86, 68, 78].map((w, i) => (
          <div key={i} className="flex items-center gap-2 mb-2">
            <span style={{ width: 13, height: 13, borderRadius: 4, background: i === 1 ? 'var(--surface2)' : 'var(--grad)', display: 'inline-grid', placeItems: 'center', color: '#fff', fontSize: 9, flex: 'none' }}>{i !== 1 && '✓'}</span>
            <span style={{ height: 6, width: `${w}%`, background: 'var(--line)', borderRadius: 3 }} />
          </div>
        ))}
        <div style={{ height: 1, background: 'var(--line)', margin: '6px 0' }} />
        <div style={{ height: 6, width: '55%', background: 'var(--line)', borderRadius: 3 }} />
      </div>
      <div className="absolute" style={{ left: -6, bottom: 112 }}><div style={box(42, {})} /></div>
    </div>
  )
}

/* ---------- REGISTER ---------- */
export function Register() {
  const nav = useNavigate(); const { setDraft, showToast } = useApp()
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [pw, setPw] = useState('')
  const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault(); const er: Record<string, string> = {}
    if (name.trim().length < 2) er.name = 'Please enter your full name.'
    if (!emailOk(email)) er.email = 'Please enter a valid email address.'
    if (pw.length < 8) er.pw = 'Password must be at least 8 characters.'
    setErrs(er); if (Object.keys(er).length) return
    setBusy(true)
    setTimeout(() => { setDraft(name.trim(), email.trim()); showToast('Account draft created — now set up your business. (Backend not connected yet.)'); nav('/setup') }, 600)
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
        <button className="grad-btn w-full py-3 text-sm mt-6" disabled={busy}>{busy ? <><Loader2 size={16} className="animate-spin" /> Creating…</> : 'Create account'}</button>
      </form>
      <p className="text-center text-sm mt-4" style={{ color: 'var(--muted)' }}>Already have an account?{' '} <Link to="/login" className="font-bold" style={{ color: 'var(--violet)' }}>Sign in</Link></p>
      <p className="text-center text-[11px] mt-6 flex items-center justify-center gap-1" style={{ color: 'var(--muted)' }}><Info size={12} /> Prototype — registration is not yet saved to a server.</p>
    </AuthShell>
  )
}

/* ---------- LOGIN ---------- */
export function Login() {
  const nav = useNavigate(); const { completeSignIn, showToast } = useApp()
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [remember, setRemember] = useState(true)
  const [errs, setErrs] = useState<Record<string, string>>({}); const [busy, setBusy] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault(); const er: Record<string, string> = {}
    if (!emailOk(email)) er.email = 'Please enter a valid email address.'
    if (!pw) er.pw = 'Please enter your password.'
    setErrs(er); if (Object.keys(er).length) return
    setBusy(true)
    setTimeout(() => { completeSignIn(undefined, email.trim()); showToast(`Welcome back${remember ? '' : ' (session only)'} — signed in to demo workspace.`); nav('/app/dashboard') }, 600)
  }
  return (
    <AuthShell>
      <h1 className="text-[1.35rem] font-bold text-center tracking-tight">Welcome back!</h1>
      <p className="text-center text-sm mt-1" style={{ color: 'var(--muted)' }}>Sign in to access your business workspace.</p>
      <div className="mt-6"><GoogleButton /></div>
      <OrDivider />
      <form onSubmit={submit} noValidate>
        <Field label="Email address" icon={<Mail size={16} />} error={errs.email}>
          <input className="input" placeholder="hello@app.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
        </Field>
        <Field label="Password" icon={<Lock size={16} />} error={errs.pw}>
          <PasswordInput placeholder="Enter password" value={pw} onChange={e => setPw(e.target.value)} />
        </Field>
        <div className="flex items-center justify-between mt-3 text-sm">
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Remember me</label>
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
      <p className="text-center text-sm mt-2 leading-relaxed" style={{ color: 'var(--muted)' }}>Enter the email you used to register and we’ll send you a link to reset your password.</p>
      {state === 'sent' ? (
        <div className="mt-7 text-center fade-up">
          <CheckCircle2 size={44} className="mx-auto" style={{ color: 'var(--ok)' }} />
          <p className="font-bold mt-3">Check your inbox</p>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>If an account exists for <strong>{email}</strong>, a reset link is on its way. <span className="block text-xs mt-2">(Demo — no email was actually sent; the backend is not connected yet.)</span></p>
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
  const nav = useNavigate(); const { business, setBusiness, completeSignIn, showToast } = useApp()
  const [form, setForm] = useState(business)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const set = (k: string, v: string) => setForm(f => k === 'country' ? { ...f, country: v, currency: currencies[v] || f.currency } : { ...f, [k]: v })
  const submit = (e: FormEvent) => {
    e.preventDefault(); const er: Record<string, string> = {}
    if (!form.name.trim()) er.name = 'Business name is required.'
    if (!form.type) er.type = 'Select a business type.'
    if (!form.country) er.country = 'Select your country.'
    if (!form.currency.trim()) er.currency = 'Currency is required.'
    setErrs(er); if (Object.keys(er).length) return
    setBusiness({ ...form, name: form.name.trim() }); completeSignIn(); showToast('Business setup saved locally (demo).'); nav('/complete')
  }
  const sel = () => <span className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-xs" style={{ color: 'var(--muted)' }}>▾</span>
  return (
    <AuthShell step="Step 2 of 2" wide>
      <h1 className="text-[1.5rem] font-extrabold tracking-tight">Tell us about your business.</h1>
      <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>This helps us tailor your experience.</p>
      <form onSubmit={submit} noValidate>
        <Field label="Business name" icon={<Building2 size={16} />} error={errs.name}>
          <input className="input" placeholder="First names in sesname" value={form.name} onChange={e => set('name', e.target.value)} />
        </Field>
        <Field label="Business type" icon={<Briefcase size={16} />} error={errs.type}>
          <select className="input" value={form.type} onChange={e => set('type', e.target.value)}><option value="">Select business type</option>{businessTypes.map(t => <option key={t}>{t}</option>)}</select>{sel()}
        </Field>
        <Field label="Country" icon={<Globe size={16} />} error={errs.country}>
          <select className="input" value={form.country} onChange={e => set('country', e.target.value)}><option value="">Select country</option>{countries.map(c => <option key={c}>{c}</option>)}</select>{sel()}
        </Field>
        <Field label="Currency" icon={<Coins size={16} />} error={errs.currency}>
          <select className="input" value={form.currency} onChange={e => set('currency', e.target.value)}>{[...new Set(Object.values(currencies))].map(c => <option key={c}>{c}</option>)}<option>TSh</option></select>{sel()}
        </Field>
        <div className="flex items-center justify-between mt-7 gap-3">
          <button type="button" className="btn-ghost px-4 py-2.5 text-sm" onClick={() => nav('/register')}><ArrowLeft size={15} /> Back</button>
          <button className="grad-btn px-6 py-2.5 text-sm">Finish setup <ArrowRight size={15} /></button>
        </div>
      </form>
    </AuthShell>
  )
}

/* ---------- COMPLETE ---------- */
export function Complete() {
  const { business } = useApp()
  return (
    <AuthShell>
      <div className="text-center pt-10 fade-up">
        <span className="inline-grid place-items-center w-20 h-20 rounded-full text-white mb-5" style={{ background: 'var(--grad)', boxShadow: '0 16px 34px rgba(232,85,110,.4)' }}><CheckCircle2 size={40} /></span>
        <h1 className="text-[1.6rem] font-extrabold tracking-tight leading-tight">Your business workspace is ready.</h1>
        <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>Everything is in place. Let’s get to work.</p>
        <p className="mt-5 inline-block surface px-4 py-2 text-sm font-bold">{business.name || 'Your business'}</p>
        <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>{[business.type, business.country, business.currency].filter(Boolean).join(' · ')}</p>
        <div className="mt-8"><Link to="/app/dashboard" className="grad-btn px-8 py-3 text-sm">Go to dashboard <ArrowRight size={16} /></Link></div>
      </div>
    </AuthShell>
  )
}

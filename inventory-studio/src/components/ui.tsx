// oxlint-disable react/only-export-components -- shared hooks/helpers alongside components
import { useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff, X, Search, PackageOpen, AlertTriangle } from 'lucide-react'
import { APP_NAME } from '../config'

export function Logo({ size = 30, light = false }: { size?: number; light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2" aria-label={APP_NAME}>
      <span style={{ width: size, height: size, borderRadius: '50%', background: 'radial-gradient(circle at 32% 28%, #FFD9A0, #FB923C 45%, #F0516B 100%)', boxShadow: '0 4px 12px rgba(240,81,107,.35)', flex: 'none', display:'inline-block' }} />
      <span style={{ fontWeight: 700, fontSize: size * 0.52, letterSpacing: '-.01em', color: light ? 'var(--sidebar-text)' : 'var(--ink)' }}>{APP_NAME}</span>
    </span>
  )
}

export function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>
  )
}

export function Field({ label, icon, error, children }: { label: string; icon?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="field-label">{label}</label>
      <div className="relative">
        {icon && <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--muted)' }}>{icon}</span>}
        {children}
      </div>
      {error && <p className="field-err" role="alert">{error}</p>}
    </div>
  )
}

interface PwProps extends InputHTMLAttributes<HTMLInputElement> { }
export function PasswordInput(props: PwProps) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input {...props} type={show ? 'text' : 'password'} className="input" style={{ paddingRight: '2.6rem' }} autoComplete={props.autoComplete || 'current-password'} />
      <button type="button" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 -translate-y-1/2 p-1" style={{ color: 'var(--muted)', background: 'none', border: 0 }}>
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  )
}

export function Modal({ title, onClose, children, danger }: { title: string; onClose: () => void; children: ReactNode; danger?: boolean }) {
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    document.addEventListener('keydown', handler)
    return () => { document.removeEventListener('keydown', handler); try { prev?.focus?.() } catch { /* element gone */ } }
  }, [])
  return (
    <div className="modal-back" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal fade-up" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between mb-3">
          <h2 className="text-lg font-bold flex items-center gap-2">{danger && <AlertTriangle size={19} style={{ color: 'var(--danger)' }} />}{title}</h2>
          <button onClick={onClose} aria-label="Close" className="p-1 rounded-md" style={{ background: 'none', border: 0, color: 'var(--muted)' }}><X size={19} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="text-center py-12 px-4">
      <PackageOpen size={40} className="mx-auto mb-3" style={{ color: 'var(--muted)' }} />
      <p className="font-bold">{title}</p><p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative flex-1 min-w-[160px]">
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="input" style={{ paddingLeft: '2.3rem' }} aria-label={placeholder} />
    </div>
  )
}

export function LineChart({ data, labels, height = 170, color = '#8B5CF6', color2 = '#F59E0B', prev }: { data: number[]; labels: string[]; height?: number; color?: string; color2?: string; prev?: number[] }) {
  const w = 560, h = height, pad = 34, max = Math.max(...data, ...(prev ?? []), 0) * 1.15
  const pts = data.map((v, i) => [pad + i * (w - pad * 2) / (data.length - 1), h - 22 - (v / max) * (h - 55)])
  const pts2 = (prev ?? []).map((v, i) => [pad + i * (w - pad * 2) / (data.length - 1), h - 22 - (v / max) * (h - 55)])
  const path = (p: number[][]) => p.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Sales trend chart">
      {[0.25, 0.5, 0.75, 1].map(f => <line key={f} x1={pad} x2={w - pad} y1={h - 22 - f * (h - 55)} y2={h - 22 - f * (h - 55)} stroke="var(--line)" strokeDasharray="3 4" />)}
      {pts2.length > 1 && <path d={path(pts2)} fill="none" stroke={color2} strokeWidth="2.2" strokeLinejoin="round" />}
      <path d={`${path(pts)} L${pts[pts.length - 1][0]},${h - 22} L${pts[0][0]},${h - 22} Z`} fill={color} opacity="0.12" />
      <path d={path(pts)} fill="none" stroke={color} strokeWidth="2.6" strokeLinejoin="round" />
      {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="3.6" fill={color} stroke="var(--surface)" strokeWidth="1.6" />)}
      {labels.map((l, i) => <text key={l} x={pts[i][0]} y={h - 5} textAnchor="middle" fontSize="11" fill="var(--muted)">{l}</text>)}
    </svg>
  )
}

export function BarChart({ data, labels, height = 160 }: { data: number[]; labels: string[]; height?: number }) {
  const max = Math.max(...data) * 1.12, bw = 560 / data.length
  const cols = ['#8B5CF6', '#F0524F', '#F97316', '#F59E0B', '#A78BFA', '#FB7185', '#F97316']
  return (
    <svg viewBox={`0 0 560 ${height}`} className="w-full" role="img" aria-label="Bar chart">
      {data.map((v, i) => { const bh = (v / max) * (height - 42); return (
        <g key={i}>
          <rect x={i * bw + bw * 0.22} y={height - 24 - bh} width={bw * 0.56} height={bh} rx="6" fill={cols[i % cols.length]} />
          <text x={i * bw + bw / 2} y={height - 7} textAnchor="middle" fontSize="11" fill="var(--muted)">{labels[i]}</text>
        </g>) })}
    </svg>
  )
}

export const deltaBadge = (v: string) => <span className="badge badge-ok">{v}</span>

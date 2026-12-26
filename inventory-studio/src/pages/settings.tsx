import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Moon, Sun, LogOut, ShieldCheck, Building2, UserRound } from 'lucide-react'
import { useApp } from '../context/app-context'
import { Head } from './inventory'
import { Field } from '../components/ui'
import { countries, currencies, businessTypes } from '../lib/data'
import { initials } from '../layout/AppLayout'
import { api } from '../lib/api'

const PERMS: Record<string, string[]> = {
  Owner: ['Everything — full access'],
  Accountant: ['Dashboard', 'Sales', 'Purchases', 'Accounting', 'Reports', 'Customers', 'Suppliers'],
  'Inventory manager': ['Dashboard', 'Inventory', 'Products', 'Purchases', 'Reports'],
  Employee: ['Dashboard', 'Sales (record)', 'Inventory (view)'],
}
const mapRole = (r: string): string => r === 'admin' ? 'Owner' : r === 'manager' ? 'Inventory manager' : r === 'cashier' ? 'Employee' : r
interface TeamMember { name: string; email: string; role: string; status: string }

function Toggle({ on, set, label, desc }: { on: boolean; set: (v: boolean) => void; label: string; desc: string }) {
  return (
    <div className="flex items-center justify-between py-3" style={{ borderTop: '1px solid var(--line)' }}>
      <div><p className="text-sm font-semibold">{label}</p><p className="text-xs" style={{ color: 'var(--muted)' }}>{desc}</p></div>
      <button role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} className="w-11 h-6 rounded-full relative flex-none" style={{ background: on ? 'var(--violet)' : 'var(--line)', border: 0, transition: 'background .2s' }}>
        <span className="absolute top-[3px] w-[18px] h-[18px] bg-white rounded-full shadow" style={{ left: on ? 23 : 3 }} />
      </button>
    </div>
  )
}

export function Settings() {
  const { business, setBusiness, userName, email, role, theme, toggleTheme, signOut, showToast } = useApp()
  const nav = useNavigate()
  const [biz, setBiz] = useState(business)
  const [tab, setTab] = useState<'Business' | 'Profile' | 'Team & roles' | 'Security'>('Business')
  const [twoFa, setTwoFa] = useState(false); const [emailAlerts, setEmailAlerts] = useState(true)
  const [team, setTeam] = useState<TeamMember[]>([])
  useEffect(() => {
    if (tab !== 'Team & roles') return
    let alive = true
    ;(async () => {
      try {
        const res = await api.get('/api/v1/users?limit=200')
        if (!alive) return
        setTeam((res?.items ?? []).map((u: any) => ({ name: u.full_name, email: u.email, role: mapRole(u.role), status: u.is_active ? 'Active' : 'Inactive' })))
      } catch {
        if (alive) setTeam([{ name: userName, email, role, status: 'Active' }])
      }
    })()
    return () => { alive = false }
  }, [tab, userName, email, role])
  const saveBiz = async (e: FormEvent) => {
    e.preventDefault()
    if (!biz.name.trim()) { showToast('Business name is required — it was not saved.'); return }
    const ok = await setBusiness({ ...biz, name: biz.name.trim() })
    if (ok) showToast('Business profile updated.')
  }
  return (
    <div className="fade-up max-w-4xl">
      <Head title="Settings" sub="Business profile, your account, team roles and security." />
      <div className="flex gap-1.5 flex-wrap mb-4">{(['Business', 'Profile', 'Team & roles', 'Security'] as const).map(t => <button key={t} className={'chip ' + (tab === t ? 'on' : '')} onClick={() => setTab(t)}>{t}</button>)}</div>

      {tab === 'Business' && <section className="surface p-5">
        <h2 className="font-bold flex items-center gap-2 mb-1"><Building2 size={18} style={{ color: 'var(--violet)' }} /> Business profile</h2>
        <p className="text-sm mb-3" style={{ color: 'var(--muted)' }}>Shown across reports and the workspace header.</p>
        <form onSubmit={saveBiz}><div className="grid sm:grid-cols-2 gap-x-4">
          <Field label="Business name"><input className="input" style={{ paddingLeft: '.8rem' }} value={biz.name} onChange={e => setBiz({ ...biz, name: e.target.value })} /></Field>
          <Field label="Business type"><select className="input" style={{ paddingLeft: '.8rem' }} value={biz.type} onChange={e => setBiz({ ...biz, type: e.target.value })}>{businessTypes.map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Country"><select className="input" style={{ paddingLeft: '.8rem' }} value={biz.country} onChange={e => setBiz({ ...biz, country: e.target.value, currency: currencies[e.target.value] || biz.currency })}>{countries.map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Base currency"><select className="input" style={{ paddingLeft: '.8rem' }} value={biz.currency} onChange={e => setBiz({ ...biz, currency: e.target.value })}>{[...new Set(Object.values(currencies))].map(c => <option key={c}>{c}</option>)}</select></Field>
        </div>
        <button className="grad-btn px-5 py-2.5 text-sm mt-4">Save business profile</button></form>
      </section>}

      {tab === 'Profile' && <section className="surface p-5">
        <h2 className="font-bold flex items-center gap-2 mb-4"><UserRound size={18} style={{ color: 'var(--violet)' }} /> User profile</h2>
        <div className="flex items-center gap-4 mb-2">
          <span className="w-16 h-16 rounded-full grid place-items-center text-lg font-extrabold text-white" style={{ background: 'var(--grad)' }}>{initials(userName)}</span>
          <div><p className="font-extrabold">{userName}</p><p className="text-sm" style={{ color: 'var(--muted)' }}>{email}</p><span className="badge badge-info mt-1 inline-block">{role}</span></div>
        </div>
        <div className="grid sm:grid-cols-2 gap-x-4">
          <Field label="Your role"><p className="input flex items-center" style={{ paddingLeft: '.8rem' }}><span className="badge badge-info">{role}</span><span className="ml-2 text-xs" style={{ color: 'var(--muted)' }}>assigned by your workspace admin on the server</span></p></Field>
          <Field label="Theme"><button type="button" className="btn-ghost w-full py-2.5 text-sm" onClick={toggleTheme}>{theme === 'light' ? <><Moon size={16} /> Dark theme</> : <><Sun size={16} /> Light theme</>}</button></Field>
        </div>
        <p className="text-xs mt-2" style={{ color: 'var(--muted)' }}>Theme preference is stored only on this device. Access: {PERMS[role]?.join(', ') ?? 'Standard access'}.</p>
        <button className="mt-5 inline-flex items-center gap-2 font-bold text-sm px-4 py-2.5 rounded-[10px] text-white" style={{ background: '#DC2626' }} onClick={() => { signOut(); nav('/welcome') }}><LogOut size={15} /> Sign out</button>
      </section>}

      {tab === 'Team & roles' && <section className="surface p-5 scroll-x">
        <h2 className="font-bold mb-1">Team & permissions</h2>
        <p className="text-sm mb-4" style={{ color: 'var(--muted)' }}>Members and roles come from the backend. Only workspace admins can see the full list.</p>
        {team.length === 0 ? <p className="text-sm py-4" style={{ color: 'var(--muted)' }}>No team members to show.</p> :
        <table><thead><tr><th>Member</th><th>Role</th><th>Status</th><th>Access</th></tr></thead>
          <tbody>{team.map(m => <tr key={m.email}><td><span className="inline-grid place-items-center w-8 h-8 rounded-full text-[11px] font-bold text-white mr-2" style={{ background: 'var(--grad)' }}>{initials(m.name)}</span><span className="font-semibold">{m.name}</span><span className="block text-[11px]" style={{ color: 'var(--muted)' }}>{m.email}</span></td>
            <td><span className="badge badge-info">{m.role}</span></td><td>{m.status}</td><td className="text-[12px]" style={{ color: 'var(--muted)' }}>{PERMS[m.role]?.join(', ') ?? 'Standard access'}</td></tr>)}</tbody></table>}
        <button className="btn-ghost px-4 py-2 text-sm mt-4" onClick={() => showToast('Ask a workspace admin to create the account on the server (name, email, password and role).')}>Invite team member</button>
      </section>}

      {tab === 'Security' && <section className="surface p-5">
        <h2 className="font-bold flex items-center gap-2 mb-2"><ShieldCheck size={18} style={{ color: 'var(--violet)' }} /> Security settings</h2>
        <Toggle on={twoFa} set={v => { setTwoFa(v); showToast('Two-factor authentication is not available on the server yet.') }} label="Two-factor authentication" desc="Require a code in addition to your password at sign-in." />
        <Toggle on={emailAlerts} set={v => { setEmailAlerts(v); showToast('Alert preference saved on this device only.') }} label="Email alerts" desc="Low-stock and payment reminders by email." />
        <div className="py-3" style={{ borderTop: '1px solid var(--line)' }}>
          <p className="text-sm font-semibold">Password</p>
          <p className="text-xs mb-2" style={{ color: 'var(--muted)' }}>Passwords are hashed server-side — never stored in the browser. Reset emails are not available yet, so ask your workspace administrator to update your password.</p>
          <button className="btn-ghost px-4 py-2 text-sm" onClick={() => showToast('Ask your workspace administrator to update your password on the server.')}>Change password</button>
        </div>
        <p className="text-[11px] mt-2" style={{ color: 'var(--muted)' }}>Sessions: the access token is kept in memory only (never localStorage); the refresh token lives in an HttpOnly cookie set by the backend.</p>
      </section>}
    </div>
  )
}

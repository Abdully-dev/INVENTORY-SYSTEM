// oxlint-disable react/only-export-components -- shared hooks/helpers alongside components
import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Boxes, Package, ShoppingCart, ShoppingBag, Users, Truck, Calculator, BarChart3, Settings, Search, Bell, Moon, Sun, Menu, X, LogOut, ChevronDown, LifeBuoy, Receipt } from 'lucide-react'
import { Logo } from '../components/ui'
import { useApp } from '../context/app-context'

const NAV_GROUPS = [
  { label: 'OVERVIEW', items: [{ to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  { label: 'INVENTORY', items: [{ to: '/app/inventory', label: 'Inventory', icon: Boxes }, { to: '/app/products', label: 'Products', icon: Package }] },
  { label: 'OPERATIONS', items: [{ to: '/app/sales', label: 'Sales', icon: ShoppingCart }, { to: '/app/purchases', label: 'Purchases', icon: ShoppingBag }] },
  { label: 'DIRECTORY', items: [{ to: '/app/customers', label: 'Customers', icon: Users }, { to: '/app/suppliers', label: 'Suppliers', icon: Truck }] },
  { label: 'INSIGHTS', items: [{ to: '/app/accounting', label: 'Accounting', icon: Calculator }, { to: '/app/expenses', label: 'Expenses', icon: Receipt }, { to: '/app/reports', label: 'Reports', icon: BarChart3 }, { to: '/app/settings', label: 'Settings', icon: Settings }] },
]
export const initials = (n: string) => (typeof n === 'string' ? n : '').split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?'

export function AppLayout() {
  const { theme, toggleTheme, business, userName, role, signOut, products, showToast } = useApp()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [q, setQ] = useState('')
  const nav = useNavigate()
  const low = products.filter(p => p.qty <= p.threshold)
  const doSignOut = () => { signOut(); nav('/welcome') }

  const Sidebar = (
    <div className="flex flex-col h-full" style={{ padding: collapsed ? '.7rem .45rem' : '.9rem .7rem' }}>
      <div className={`${collapsed ? 'justify-center' : ''} flex items-center px-1 pb-4`} style={{ borderBottom: '1px solid var(--sidebar-line)' }}>
        {collapsed ? <span style={{ width: 28, height: 28, borderRadius: '50%', background: 'radial-gradient(circle at 32% 28%,#FFD9A0,#FB923C 45%,#F0516B)', display: 'inline-block' }} /> : <Logo size={26} light />}
      </div>
      <nav className="flex-1 overflow-y-auto mt-3" aria-label="Main">
        {NAV_GROUPS.map(group => <div className="nav-group" key={group.label}>
          {!collapsed && <p className="nav-group-label">{group.label}</p>}
          {group.items.map(n => <NavLink key={n.to} to={n.to} onClick={() => setMobileOpen(false)} title={collapsed ? n.label : undefined}
            className={({ isActive }) => 'nav-item ' + (isActive ? 'active' : '')} style={collapsed ? { justifyContent: 'center' } : undefined}>
            <n.icon size={16} style={{ flex: 'none' }} />{!collapsed && n.label}
          </NavLink>)}
        </div>)}
      </nav>
      {!collapsed && (
        <div className="rounded-xl p-3 mt-2" style={{ background: 'var(--sidebar-hover)', border: '1px solid var(--sidebar-line)' }}>
          <p className="text-[13px] font-bold" style={{ color: 'var(--sidebar-text)' }}>Need help?</p>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--sidebar-muted)' }}>Support & onboarding</p>
          <button onClick={() => showToast('Help centre is not connected in this prototype.')} className="mt-2 text-[11px] font-bold inline-flex items-center gap-1" style={{ background: 'none', border: 0, color: 'var(--orange)' }}><LifeBuoy size={13} /> Get help →</button>
        </div>
      )}
      <div className="flex items-center gap-2 mt-3 pt-3" style={{ borderTop: '1px solid var(--sidebar-line)' }}>
        <span className="w-9 h-9 rounded-full grid place-items-center text-[12px] font-bold text-white flex-none" style={{ background: 'var(--grad)' }}>{initials(userName)}</span>
        {!collapsed && <div className="min-w-0 flex-1"><p className="text-[13px] font-bold truncate" style={{ color: 'var(--sidebar-text)' }}>{userName}</p><p className="text-[11px]" style={{ color: 'var(--sidebar-muted)' }}>{role}</p></div>}
        <button onClick={doSignOut} aria-label="Sign out" title="Sign out" className="p-1.5 rounded-lg" style={{ background: 'none', border: 0, color: 'var(--sidebar-muted)' }}><LogOut size={16} /></button>
      </div>
    </div>
  )

  return (
    <div className="app-frame flex min-h-screen" style={{ background: 'var(--bg)' }}>
      <aside className="app-sidebar hidden lg:block h-full flex-none transition-all" style={{ width: collapsed ? 68 : 184, background: 'linear-gradient(180deg,var(--sidebar),var(--sidebar2))', borderRight: '1px solid var(--sidebar-line)' }}>{Sidebar}</aside>
      {mobileOpen && <div className="fixed inset-0 z-[90] lg:hidden"><div className="absolute inset-0" style={{ background: 'rgba(4,7,9,.65)' }} onClick={() => setMobileOpen(false)} /><aside className="absolute left-0 top-0 h-full w-[240px]" style={{ background: 'linear-gradient(180deg,var(--sidebar),var(--sidebar2))', borderRight: '1px solid var(--sidebar-line)' }}><button onClick={() => setMobileOpen(false)} aria-label="Close navigation" className="absolute top-3 right-3 p-1.5 rounded-lg z-10" style={{ background: 'none', border: 0, color: 'var(--sidebar-text)' }}><X size={18} /></button>{Sidebar}</aside></div>}

      <div className="app-workspace flex-1 min-w-0 flex flex-col">
        <header className="app-toolbar sticky top-0 z-[60] flex items-center gap-3 px-4 py-3" style={{ background: 'color-mix(in srgb, var(--surface) 88%, transparent)', backdropFilter: 'blur(10px)', borderBottom: '1px solid var(--line)' }}>
          <button className="lg:hidden p-1.5" onClick={() => setMobileOpen(true)} aria-label="Open navigation" style={{ background: 'none', border: 0, color: 'var(--ink)' }}><Menu size={20} /></button>
          <button className="hidden lg:block p-1.5" onClick={() => setCollapsed(c => !c)} aria-label="Collapse sidebar" style={{ background: 'none', border: 0, color: 'var(--muted)' }}><Menu size={18} /></button>
          <div className="relative flex-1 max-w-md hidden sm:block">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search anything…" aria-label="Search" className="input" style={{ paddingLeft: '2.2rem', background: 'var(--surface2)' }}
              onKeyDown={e => { if (e.key === 'Enter' && q.trim()) { nav(`/app/inventory?q=${encodeURIComponent(q)}`); setQ('') } }} />
          </div>
          <div className="relative ml-auto">
            <button onClick={() => { setNotifOpen(o => !o); setMenuOpen(false) }} aria-label={`Notifications, ${low.length} low stock alerts`} className="p-2 rounded-full relative" style={{ background: 'var(--surface2)', border: '1px solid var(--line)' }}>
              <Bell size={17} />{low.length > 0 && <span className="absolute -top-1 -right-1 text-[10px] font-extrabold text-white rounded-full px-1" style={{ background: 'var(--coral)' }}>{low.length}</span>}
            </button>
            {notifOpen && <div className="absolute right-0 mt-2 w-72 surface p-3 z-50">
              <p className="font-bold text-sm mb-2">Alerts</p>
              {low.length === 0 ? <p className="text-sm" style={{ color: 'var(--muted)' }}>No low-stock alerts.</p> : low.slice(0, 4).map(p => <p key={p.id} className="text-[13px] py-1.5 flex justify-between gap-2" style={{ borderTop: '1px solid var(--line)' }}><span>{p.name}</span><strong style={{ color: 'var(--danger)' }}>{p.qty} left</strong></p>)}
              <button className="text-xs font-bold mt-2" style={{ color: 'var(--violet)', background: 'none', border: 0 }} onClick={() => { nav('/app/inventory'); setNotifOpen(false) }}>View inventory →</button>
            </div>}
          </div>
          <button onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} className="p-2 rounded-full" style={{ background: 'var(--surface2)', border: '1px solid var(--line)' }}>{theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}</button>
          <div className="relative">
            <button onClick={() => { setMenuOpen(o => !o); setNotifOpen(false) }} className="flex items-center gap-2 p-1 rounded-full" style={{ background: 'none', border: 0 }} aria-haspopup="menu" aria-expanded={menuOpen}>
              <span className="w-9 h-9 rounded-full grid place-items-center text-[12px] font-bold text-white" style={{ background: 'var(--grad)' }}>{initials(userName)}</span>
              <span className="hidden xl:block text-left leading-tight"><span className="block text-[12px] font-bold max-w-[130px] truncate">{userName}</span><span className="block text-[11px] truncate" style={{ color: 'var(--muted)' }}>{business.name}</span></span>
              <ChevronDown size={15} style={{ color: 'var(--muted)' }} />
            </button>
            {menuOpen && <div className="absolute right-0 mt-2 w-56 surface p-2 z-50" role="menu">
              <p className="px-2 py-1.5 text-sm font-bold">{userName}<span className="block text-xs font-normal" style={{ color: 'var(--muted)' }}>{role} · {business.name}</span></p>
              <button className="w-full text-left px-2 py-2 rounded-lg text-sm hover:opacity-80" style={{ background: 'none', border: 0, color: 'var(--ink)' }} onClick={() => { nav('/app/settings'); setMenuOpen(false) }}>Profile & settings</button>
              <button className="w-full text-left px-2 py-2 rounded-lg text-sm" style={{ background: 'none', border: 0, color: 'var(--danger)' }} onClick={doSignOut}>Sign out</button>
            </div>}
          </div>
        </header>
        <main className="app-content flex-1 p-4 md:p-5 max-w-[1400px] w-full mx-auto"><Outlet /></main>
        <footer className="px-6 pb-5 text-[11px]" style={{ color: 'var(--muted)' }}>Inventory Studio · Connected to the FastAPI + SQL Server backend</footer>
      </div>
    </div>
  )
}

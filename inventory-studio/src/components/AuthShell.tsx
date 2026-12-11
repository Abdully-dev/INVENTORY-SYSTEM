import type { ReactNode } from 'react'
import { Moon, Sun } from 'lucide-react'
import { Logo } from './ui'
import { useApp } from '../context/app-context'

/**
 * Auth background — faithful to the reference: three concentric, vertically
 * elongated ovals (peach outer band → pale mid → ivory inner) extending
 * beyond the viewport top/bottom. The form sits directly on the inner oval.
 * NOTE: centering is done with inline transform only — Tailwind v4 translate
 * utilities use the separate CSS `translate` property, which would stack
 * with `transform` and shift the oval off-center.
 */
const oval = (width: string, height: string, background: string, shadow?: string): React.CSSProperties => ({
  position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)',
  width, height, borderRadius: '50%', background, boxShadow: shadow, pointerEvents: 'none',
})

export function AuthShell({ children, step, wide }: { children: ReactNode; step?: string; wide?: boolean }) {
  const { theme, toggleTheme } = useApp()
  return (
    <main className="relative min-h-screen overflow-hidden" style={{ background: 'var(--ivory)' }}>
      <div aria-hidden="true" style={oval('min(865px,136vw)', '152vh', 'linear-gradient(180deg,var(--oval1) 0%,var(--oval2) 45%,var(--oval3) 100%)', 'inset 0 0 120px var(--oval-shadow)')} />
      <div aria-hidden="true" style={oval('min(770px,124vw)', '144vh', 'linear-gradient(180deg,var(--oval-mid1),var(--oval-mid2))')} />
      <div aria-hidden="true" style={oval('min(670px,112vw)', '136vh', 'linear-gradient(180deg,var(--oval-in1),var(--oval-in2))', 'inset 0 0 60px var(--oval-glow)')} />

      <button onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
        className="absolute top-4 right-4 z-20 p-2 rounded-full"
        style={{ background: 'var(--toggle-bg)', border: '1px solid var(--line)', color: 'var(--ink)' }}>
        {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
      </button>

      <div className="relative z-10 mx-auto px-4 pb-16" style={{ width: wide ? 'min(600px,100%)' : 'min(420px,100%)' }}>
        <header className="pt-6 pb-2">
          {wide ? (
            <>
              <div className="flex items-center justify-between">
                <Logo size={19} />
                {step && <span className="text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>{step}</span>}
              </div>
              {step && <div className="mt-4 h-[3px] rounded-full overflow-hidden" style={{ background: 'var(--line)' }}>
                <div style={{ height: '100%', width: step.startsWith('Step 1') ? '50%' : '100%', background: 'var(--grad)' }} />
              </div>}
            </>
          ) : (
            <div className="relative">
              <div className="flex justify-center"><Logo size={19} /></div>
              {step && <span className="absolute right-12 sm:right-0 top-1 text-[11px] font-semibold" style={{ color: 'var(--muted)' }}>{step}</span>}
              {step && <div className="mx-auto mt-4 h-[3px] rounded-full overflow-hidden" style={{ background: 'var(--line)', width: '86%' }}>
                <div style={{ height: '100%', width: '50%', background: 'var(--grad)' }} />
              </div>}
            </div>
          )}
        </header>
        <div className="fade-up pt-4">{children}</div>
      </div>
    </main>
  )
}

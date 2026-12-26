import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(err: unknown) { console.error(err) }
  clearAndReload = () => {
    try { Object.keys(localStorage).filter(k => k.startsWith('is:')).forEach(k => localStorage.removeItem(k)) } catch { /* ignore */ }
    try { Object.keys(sessionStorage).filter(k => k.startsWith('is:')).forEach(k => sessionStorage.removeItem(k)) } catch { /* ignore */ }
    location.reload()
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="flex min-h-[100svh] items-center justify-center px-6 text-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Something went wrong</h1>
          <p className="text-sm mt-2" style={{ color: 'var(--muted)' }}>The workspace couldn’t load — saved browser preferences may be corrupted. Your backend data is unaffected.</p>
          <div className="mt-6"><button onClick={this.clearAndReload} className="grad-btn px-6 py-2.5 text-sm">Clear saved preferences &amp; reload</button></div>
        </div>
      </main>
    )
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

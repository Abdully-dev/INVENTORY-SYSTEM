
import { useEffect, useState } from 'react'
import { ArrowRight, Moon, Sun } from 'lucide-react'
import './App.css'

type Theme = 'light' | 'dark'
type Screen = 'welcome' | 'business'

function App() {
  const [theme, setTheme] = useState<Theme>('light')
  const [screen, setScreen] = useState<Screen>('welcome')
  const [showSplash, setShowSplash] = useState(true)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowSplash(false)
    }, 1200)

    return () => window.clearTimeout(timer)
  }, [])

  if (showSplash) {
    return (
      <main className={`splash ${theme}`}>
        <div className="splash-dot" />
      </main>
    )
  }

  return (
    <main className={`app-shell ${theme}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <span className="brand-name">Your application</span>
        </div>

        <button
          className="theme-toggle"
          onClick={() =>
            setTheme((current) =>
              current === 'light' ? 'dark' : 'light',
            )
          }
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          {theme === 'light' ? <Moon size={19} /> : <Sun size={19} />}
        </button>
      </header>

      <section className="welcome-content">
        {screen === 'welcome' ? (
          <>
            <div className="eyebrow">
              <span className="eyebrow-dot" />
              BUSINESS MANAGEMENT, SIMPLIFIED
            </div>

            <h1>
              Welcome<span>.</span>
            </h1>

            <p className="welcome-subtitle">
              Your business, better understood.
            </p>

            <p className="welcome-description">
              Manage your inventory, understand your finances and
              make better business decisions from one workspace.
            </p>

            <button
              className="primary-button"
              onClick={() => setScreen('business')}
            >
              Get started <ArrowRight size={18} />
            </button>

            <p className="welcome-footer">
              A simpler way to stay in control.
            </p>
          </>
        ) : (
          <BusinessSetup
            onBack={() => setScreen('welcome')}
          />
        )}
      </section>

      <footer className="app-footer">
        <span>YOUR BUSINESS WORKSPACE</span>
        <span>Designed for clarity.</span>
      </footer>
    </main>
  )
}

type BusinessSetupProps = {
  onBack: () => void
}

function BusinessSetup({ onBack }: BusinessSetupProps) {
  const [businessName, setBusinessName] = useState('')
  const [businessType, setBusinessType] = useState('')

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!businessName.trim() || !businessType) return

    alert(
      `Business details captured: ${businessName} (${businessType}).`,
    )
  }

  return (
    <div className="business-setup">
      <button className="back-button" onClick={onBack}>
        ← Back
      </button>

      <div className="eyebrow">
        <span className="eyebrow-dot" />
        LET'S GET TO KNOW YOUR BUSINESS
      </div>

      <h1 className="setup-title">Your business.</h1>

      <p className="welcome-description">
        First, tell us a little about the business you'll be managing.
      </p>

      <form onSubmit={handleSubmit} className="setup-form">
        <label htmlFor="business-name">Business name</label>
        <input
          id="business-name"
          value={businessName}
          onChange={(event) => setBusinessName(event.target.value)}
          placeholder="e.g. Kalima Electronics"
          required
        />

        <label htmlFor="business-type">Business type</label>
        <select
          id="business-type"
          value={businessType}
          onChange={(event) => setBusinessType(event.target.value)}
          required
        >
          <option value="">Select your business type</option>
          <option value="Retail">Retail</option>
          <option value="Wholesale">Wholesale</option>
          <option value="Supermarket">Supermarket</option>
          <option value="Pharmacy">Pharmacy</option>
          <option value="Electronics">Electronics</option>
          <option value="Hardware">Hardware</option>
          <option value="Clothing">Clothing</option>
          <option value="Other">Other</option>
        </select>

        <button className="primary-button" type="submit">
          Continue <ArrowRight size={18} />
        </button>
      </form>
    </div>
  )
}

export default App

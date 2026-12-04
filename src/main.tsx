import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { AccessibilityProvider, useAccessibility } from './context/AccessibilityContext'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './lib/toast'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/dashboard.css'

registerSW({ immediate: true })

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } } })

function MotionShell({ children }: { children: React.ReactNode }) {
  const { reducedMotion } = useAccessibility()
  return <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>{children}</MotionConfig>
}

function dismissPwaSplash() {
  const splash = document.getElementById('pwa-splash')
  if (!splash) return
  const hasOAuthReturn =
    window.location.hash.includes('access_token=') ||
    window.location.search.includes('code=') ||
    window.location.search.includes('error=') ||
    window.location.hash.includes('error=')
  if (hasOAuthReturn) {
    splash.remove()
    return
  }
  window.requestAnimationFrame(() => {
    window.setTimeout(() => {
      splash.classList.add('pwa-splash--hide')
      window.setTimeout(() => splash.remove(), 400)
    }, 450)
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HelmetProvider>
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <AccessibilityProvider>
            <MotionShell>
              <BrowserRouter>
                <AuthProvider>
                  <ToastProvider>
                    <App />
                  </ToastProvider>
                </AuthProvider>
              </BrowserRouter>
            </MotionShell>
          </AccessibilityProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </HelmetProvider>
  </React.StrictMode>,
)

dismissPwaSplash()

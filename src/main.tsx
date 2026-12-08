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
import { RegionProvider } from './context/RegionContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './lib/toast'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/dashboard.css'
import './styles/tour.css'

if (import.meta.env.PROD) {
  let reloading = false
  const hadController = Boolean(typeof navigator !== 'undefined' && navigator.serviceWorker?.controller)

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return
      reloading = true
      window.location.reload()
    })
  }

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true)
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      const checkUpdate = () => {
        void registration.update().catch(() => {})
      }
      checkUpdate()
      window.setInterval(checkUpdate, 60_000)
      window.addEventListener('online', checkUpdate)
      window.addEventListener('pageshow', (e) => {
        if (e.persisted) checkUpdate()
      })
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkUpdate()
      })
    },
  })
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((reg) => void reg.unregister())
  })
}

const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 45_000 } } })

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
                  <RegionProvider>
                    <ToastProvider>
                      <App />
                    </ToastProvider>
                  </RegionProvider>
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

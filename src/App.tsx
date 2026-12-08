import { Component, lazy, Suspense, useEffect, type ErrorInfo, type ReactNode } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import {
  PublicLayout,
  ProtectedRoute,
  RequireAuth,
  RequireAccess,
  RequireRole,
  AccountShell,
} from './components/Layout'
import { PageSkeleton } from './components/Common'
import { MetadataManager } from './components/MetadataManager'
import { OfflineIndicator } from './components/OfflineIndicator'
import { MapsQuotaBanner } from './components/MapsQuotaBanner'
import { WaterGlassTouchEffect } from './components/WaterGlassTouchEffect'
import { useAuth } from './context/AuthContext'
import { initialAuthParams } from './lib/supabase'
import { useNotifications } from './lib/hooks'
import { isAlertsOptedOut, usePushNotifications } from './lib/usePushNotifications'
import { useToast } from './lib/toast'
import { TourProvider } from './features/tour/TourProvider'
import { TourOverlay } from './features/tour/TourOverlay'

import { TwiVoiceGuide } from './components/TwiVoiceGuide'

const L = (f: () => Promise<any>) => lazy(f)
const Welcome = L(() => import('./pages/public/Welcome'))
const Home = L(() => import('./pages/public/Home'))
const PlatformGuide = L(() => import('./pages/public/PlatformGuide'))
const AiChat = L(() => import('./pages/public/AiChat'))
const ExploreCities = L(() => import('./pages/public/ExploreCities'))
const Regions = L(() => import('./pages/public/Regions'))
const Explore = L(() => import('./pages/public/Explore'))
const PropertyDetails = L(() => import('./pages/public/PropertyDetails'))
const PayAccess = L(() => import('./pages/public/PayAccess'))
const Static = L(() => import('./pages/public/StaticPages'))
const Contact = L(() => import('./pages/public/Contact'))
const Login = L(() => import('./pages/public/Login'))
const Signup = L(() => import('./pages/public/Signup'))
const AuthExtra = L(() => import('./pages/public/AuthExtra'))
const PaymentCallback = L(() => import('./pages/shared/PaymentCallback'))
const Notifications = L(() => import('./pages/shared/Notifications'))
const PaymentHistory = L(() => import('./pages/shared/PaymentHistory'))
const ProfileSettings = L(() => import('./pages/shared/ProfileSettings'))
const SavedProperties = L(() => import('./pages/shared/SavedProperties'))
const Tenant = L(() => import('./pages/tenant/Tenant'))
const Landlord = L(() => import('./pages/landlord/Landlord'))
const AddProperty = L(() => import('./pages/landlord/AddProperty'))
const Admin = L(() => import('./pages/admin/Admin'))

const pages = (name: string) => {
  const C = Static
  return <C page={name} />
}
const X = ({ k }: { k: string }) => {
  const C = AuthExtra
  return <C mode={k} />
}

function OAuthReturnBridge() {
  const loc = useLocation()
  const nav = useNavigate()
  const { session, loading } = useAuth()

  useEffect(() => {
    if (loc.pathname !== '/') return
    const search = loc.search || initialAuthParams.search
    const hash = loc.hash || initialAuthParams.hash
    const sp = new URLSearchParams(search)
    const hp = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)

    const isRecovery =
      sp.get('auth') === 'reset' ||
      sp.get('type') === 'recovery' ||
      hp.get('type') === 'recovery'

    if (isRecovery) {
      nav(`/reset-password${search}${hash}`, { replace: true })
      return
    }

    const hasAuthParams =
      sp.get('auth') === 'callback' ||
      sp.has('code') ||
      sp.has('error') ||
      sp.has('error_description') ||
      hp.has('access_token') ||
      hp.has('error') ||
      hp.has('error_description')

    if (hasAuthParams) {
      nav(`/auth/callback${search}${hash}`, { replace: true })
      return
    }

    if (!loading && localStorage.getItem('fie_oauth_pending') === '1') {
      localStorage.removeItem('fie_oauth_pending')
      if (session) {
        nav('/auth/callback', { replace: true })
      }
    }
  }, [loc.pathname, loc.search, loc.hash, loading, session, nav])

  return null
}

function PushNavigationBridge() {
  const nav = useNavigate()

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'NOTIFICATION_NAVIGATE' && typeof event.data.url === 'string') {
        nav(event.data.url)
      }
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [nav])

  return null
}

function AutoAlertsActivator() {
  const { profile } = useAuth()
  const toast = useToast()
  const { supported, permission, enable } = usePushNotifications()
  useNotifications()

  useEffect(() => {
    const userId = profile?.id
    if (!userId || isAlertsOptedOut(userId)) return

    const onRealtimeAlert = (ev: Event) => {
      const detail = (ev as CustomEvent<{ title?: string; message?: string }>).detail
      if (!detail?.title) return
      const summary = detail.message ? `${detail.title}: ${detail.message}` : detail.title
      toast(summary, 'ok')
    }
    window.addEventListener('forrent:realtime-notification', onRealtimeAlert)

    if (supported && permission === 'default') {
      const promptKey = `forrent_auto_alert_prompted:${userId}`
      let alreadyPrompted = false
      try {
        alreadyPrompted = window.sessionStorage.getItem(promptKey) === '1'
      } catch {
        alreadyPrompted = false
      }

      if (!alreadyPrompted) {
        const triggerOnce = () => {
          try {
            window.sessionStorage.setItem(promptKey, '1')
          } catch {
            // ignore storage errors
          }
          window.removeEventListener('pointerdown', triggerOnce)
          window.removeEventListener('keydown', triggerOnce)
          void enable()
        }
        window.addEventListener('pointerdown', triggerOnce, { once: true })
        window.addEventListener('keydown', triggerOnce, { once: true })
        const timer = window.setTimeout(() => {
          if (Notification.permission === 'default') {
            try {
              window.sessionStorage.setItem(promptKey, '1')
            } catch {
              // ignore storage errors
            }
            void enable().catch(() => {})
          }
        }, 1200)

        return () => {
          window.clearTimeout(timer)
          window.removeEventListener('pointerdown', triggerOnce)
          window.removeEventListener('keydown', triggerOnce)
          window.removeEventListener('forrent:realtime-notification', onRealtimeAlert)
        }
      }
    }

    return () => {
      window.removeEventListener('forrent:realtime-notification', onRealtimeAlert)
    }
  }, [profile?.id, supported, permission, enable, toast])

  return null
}

class RouteErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected error while loading this page.' }
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {}

  render() {
    if (this.state.hasError) {
      return (
        <div className="container section">
          <div className="card stack" style={{ maxWidth: 520, marginInline: 'auto' }}>
            <h2>Unable to display this page</h2>
            <p className="muted" style={{ margin: 0 }}>
              {this.state.message}
            </p>
            <div className="row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.location.reload()}
              >
                Reload website
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  this.setState({ hasError: false, message: '' })
                  window.location.assign('/')
                }}
              >
                Go to Welcome
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const T = Tenant
  const Ld = Landlord
  const Ad = Admin

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <MetadataManager />
      <OfflineIndicator />
      <MapsQuotaBanner />
      <OAuthReturnBridge />
      <PushNavigationBridge />
      <AutoAlertsActivator />
      <TourProvider>
        <RouteErrorBoundary>
          <Suspense fallback={<PageSkeleton />}>
            <Routes>
          {/* Entry & Account Authentication */}
          <Route path="/" element={<Welcome />} />
          <Route path="login" element={<Login />} />
          <Route path="signup" element={<Signup />} />
          <Route path="forgot-password" element={<X k="forgot" />} />
          <Route path="reset-password" element={<X k="reset" />} />
          <Route path="auth/callback" element={<X k="callback" />} />

          {/* Pre-login & open informational pages */}
          <Route element={<PublicLayout />}>
            <Route path="about" element={pages('about')} />
            <Route path="guide" element={<PlatformGuide />} />
            <Route path="privacy" element={pages('privacy')} />
            <Route path="terms" element={pages('terms')} />
          </Route>

          {/* Payment Gate & Paystack Callback (Sign-in Required, Pre-Access) */}
          <Route element={<RequireAuth />}>
            <Route path="pay" element={<PayAccess />} />
            <Route path="payment/callback" element={<PaymentCallback />} />
          </Route>

          {/* Full Website (Account + Paid Access Pass Required) */}
          <Route element={<RequireAccess />}>
            <Route path="ai-chat" element={<AiChat />} />
            <Route element={<PublicLayout />}>
              <Route path="explore-cities" element={<ExploreCities />} />
              <Route path="regions" element={<Regions />} />
              <Route path="home" element={<Home />} />
              <Route path="explore" element={<Explore />} />
              <Route path="saved" element={<SavedProperties />} />
              <Route path="properties/:id" element={<PropertyDetails />} />
              <Route path="how-it-works" element={pages('how')} />
              <Route path="help" element={pages('help')} />
              <Route path="faq" element={pages('faq')} />
              <Route path="contact" element={<Contact />} />

              <Route element={<AccountShell section="account" />}>
                <Route path="notifications" element={<Notifications />} />
                <Route path="payments" element={<PaymentHistory />} />
                <Route path="settings" element={<ProfileSettings />} />
              </Route>

              <Route path="tenant" element={<RequireRole role="tenant" />}>
                <Route index element={<Navigate to="/explore" replace />} />
                <Route path="find" element={<Navigate to="/explore" replace />} />
                <Route path="subscription" element={<Navigate to="/pay" replace />} />
                <Route element={<AccountShell section="tenant" />}>
                  <Route path="saved" element={<T page="saved" />} />
                  <Route path="payments" element={<PaymentHistory />} />
                  <Route path="notifications" element={<Notifications />} />
                  <Route path="settings" element={<ProfileSettings />} />
                </Route>
              </Route>

              <Route path="landlord" element={<RequireRole role="landlord" />}>
                <Route index element={<Navigate to="/landlord/properties" replace />} />
                <Route element={<AccountShell section="landlord" />}>
                  <Route path="properties" element={<Ld page="properties" />} />
                  <Route path="properties/new" element={<AddProperty />} />
                  <Route path="properties/:id/edit" element={<AddProperty />} />
                  <Route path="analytics" element={<Ld page="analytics" />} />
                  <Route path="inquiries" element={<Ld page="inquiries" />} />
                  <Route path="payments" element={<PaymentHistory />} />
                  <Route path="notifications" element={<Notifications />} />
                  <Route path="settings" element={<ProfileSettings />} />
                </Route>
              </Route>
            </Route>
          </Route>

          <Route path="admin" element={<ProtectedRoute role="admin" />}>
            <Route index element={<Ad page="overview" />} />
            <Route path="users" element={<Ad page="users" />} />
            <Route path="tenants" element={<Ad page="tenants" />} />
            <Route path="landlords" element={<Ad page="landlords" />} />
            <Route path="properties" element={<Ad page="properties" />} />
            <Route path="approvals" element={<Ad page="approvals" />} />
            <Route path="payments" element={<Ad page="payments" />} />
            <Route path="revenue" element={<Ad page="revenue" />} />
            <Route path="reports" element={<Ad page="reports" />} />
            <Route path="announcements" element={<Ad page="announcements" />} />
            <Route path="content" element={<Ad page="content" />} />
            <Route path="settings" element={<Ad page="settings" />} />
            <Route path="audit" element={<Ad page="audit" />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </RouteErrorBoundary>
        <Suspense fallback={null}>
          <TwiVoiceGuide />
        </Suspense>
        <TourOverlay />
        <WaterGlassTouchEffect />
      </TourProvider>
    </>
  )
}

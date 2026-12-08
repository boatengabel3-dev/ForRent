import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, Navigate, useLocation } from 'react-router-dom'
import {
  Menu,
  Bell,
  LogOut,
  Home as HomeIcon,
  Building2,
  Users,
  ClipboardCheck,
  Flag,
  Megaphone,
  FileText,
  Settings,
  ScrollText,
  Wallet,
  TrendingUp,
  UserCheck,
  User,
  SlidersHorizontal,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from 'lucide-react'
import { useAuth, homeFor } from '../context/AuthContext'
import { useRegion } from '../context/RegionContext'
import { useNotifications } from '../lib/hooks'
import { isConfigured } from '../lib/supabase'
import {
  getAdminRestrictionReason,
  getSupabaseHostLabel,
  isAdminConsoleAccessible,
  isRestrictedAdminHost,
  isSupabaseUrlLive,
} from '../lib/adminAccess'
import { Logo, PageSkeleton } from './Common'
import { NavigationMenu } from './NavigationMenu'
import { AfricanSymbolsBackground, GyeNyameSymbol } from './PaymentBrandMarks'
import { Stage3D } from './Motion3D'
import { PWAInstallButton } from './PWAInstallButton'
import { ThemeToggle } from './ThemeToggle'
import { AccessibilityBar } from './AccessibilityBar'
import { TourLauncher } from '../features/tour/TourLauncher'
import { TOUR_ANCHORS } from '../features/tour/anchors'
import type { Role } from '../lib/types'

interface NavTab {
  to: string
  label: string
  end?: boolean
}

export function Navbar() {
  return <NavigationMenu />
}

export function Footer() {
  const { profile } = useAuth()
  return (
    <footer className="footer footer--oval">
      <GyeNyameSymbol className="footer-gye-nyame" />
      <div className="container cols">
        <div className="footer-brand-col">
          <Logo to={profile ? '/home' : '/'} />
          <p className="footer-desc">
            Verified rental homes across all 16 regions of Ghana. Transparent pricing in Ghanaian
            Cedi with secure payments powered by Paystack.
          </p>
        </div>
        <div>
          <h4>Platform</h4>
          <Link to="/">Welcome</Link>
          {profile ? (
            <>
              <Link to="/explore">Explore properties</Link>
              <Link to="/saved">Saved properties</Link>
              <Link to="/how-it-works">How it works</Link>
            </>
          ) : (
            <>
              <Link to="/login">Sign in</Link>
              <Link to="/signup">Create account</Link>
            </>
          )}
        </div>
        <div>
          <h4>Support</h4>
          <Link to="/guide">User &amp; Booking Guide</Link>
          {profile ? (
            <>
              <TourLauncher variant="link" label="Take guided tour" />
              <Link to="/help">Help centre</Link>
              <Link to="/faq">FAQ</Link>
              <Link to="/contact">Contact us</Link>
            </>
          ) : (
            <Link to="/about">About ForRent</Link>
          )}
        </div>
        <div>
          <h4>Legal</h4>
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/terms">Terms and conditions</Link>
          <Link to="/about">About ForRent</Link>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} ForRent Ghana. All rights reserved.</span>
        <span className="footer-meta">Ghanaian Cedi (GH₵) · Paystack Verified</span>
      </div>
    </footer>
  )
}

export function PublicLayout() {
  const loc = useLocation()
  return (
    <>
      <AfricanSymbolsBackground />
      <NavigationMenu />
      <main id="main-content" tabIndex={-1} className="with-nav">
        <Stage3D stageKey={loc.pathname}>
          <Outlet />
        </Stage3D>
      </main>
      <Footer />
    </>
  )
}

function AccountGuardContent() {
  const { session, profile, loading, profileMissing, refreshProfile, signOut } = useAuth()
  const loc = useLocation()

  if (loading) return { state: 'loading' as const }
  if (!session) {
    return {
      state: 'redirect' as const,
      el: <Navigate to="/login" state={{ from: `${loc.pathname}${loc.search}` }} replace />,
    }
  }
  if (!profile && profileMissing) {
    return {
      state: 'missing' as const,
      el: (
        <div className="container section">
          <div className="card stack" style={{ maxWidth: 520, marginInline: 'auto' }}>
            <h2>Finish setting up your profile</h2>
            <p className="alert bad">
              Your account signed in ({session.user.email}), but your profile record was not found in
              Supabase. Ensure the database setup SQL script has been run, then retry.
            </p>
            <div className="row">
              <button type="button" className="btn btn-primary" onClick={refreshProfile}>
                Retry
              </button>
              <button type="button" className="btn btn-ghost" onClick={signOut}>
                Sign out
              </button>
            </div>
          </div>
        </div>
      ),
    }
  }
  if (!profile) return { state: 'loading' as const }
  if (profile.account_status === 'suspended') {
    return {
      state: 'suspended' as const,
      el: (
        <div className="container section">
          <div className="alert bad">
            This account has been suspended. Please contact support.
          </div>
        </div>
      ),
    }
  }
  return { state: 'ok' as const, profile }
}

/** Requires a signed-in, active account (used for /pay and /payment/callback). */
export function RequireAuth() {
  const guard = AccountGuardContent()
  if (guard.state === 'loading') return <PageSkeleton />
  if (guard.state !== 'ok') return guard.el
  return <Outlet />
}

/** Enforces signed-in account and region setup while letting users browse listings before paying. */
export function RequireAccess() {
  const guard = AccountGuardContent()
  const { hasChosenRegion, regionReady } = useRegion()
  const loc = useLocation()

  if (guard.state === 'loading') return <PageSkeleton />
  if (guard.state !== 'ok') return guard.el
  if (!regionReady) return <PageSkeleton />
  if (
    !hasChosenRegion &&
    guard.profile.role !== 'admin' &&
    loc.pathname !== '/explore-cities' &&
    loc.pathname !== '/regions'
  ) {
    return <Navigate to="/explore-cities" state={{ from: `${loc.pathname}${loc.search}` }} replace />
  }
  return <Outlet />
}

/** Restricts a route tree inside PublicLayout to a specific user role. */
export function RequireRole({ role }: { role: Role }) {
  const { profile, loading } = useAuth()
  if (loading || !profile) return <PageSkeleton />
  if (profile.role !== role) return <Navigate to={homeFor(profile.role)} replace />
  return <Outlet />
}

/** Clean, non-dashboard shell with top horizontal sub-navigation & dynamic route header. */
export function AccountShell({ section }: { section: 'account' | 'landlord' | 'tenant' }) {
  const { profile } = useAuth()
  const notifs = useNotifications()
  const unread = (notifs.data ?? []).filter((n: any) => !n.is_read).length
  const loc = useLocation()

  const accountTabs: NavTab[] = [
    { to: '/settings', label: 'Profile Settings' },
    { to: '/notifications', label: unread > 0 ? `Notifications (${unread})` : 'Notifications' },
    { to: '/payments', label: 'Payment History' },
    { to: '/contact', label: 'Contact Support' },
    ...(profile?.role === 'admin' && isAdminConsoleAccessible()
      ? [{ to: '/admin', label: 'Admin Console' }]
      : []),
    ...(profile?.role !== 'admin' ? [{ to: '/pay', label: 'Access Pass' }] : []),
  ]

  const landlordTabs: NavTab[] = [
    { to: '/landlord/properties', label: 'My Properties', end: true },
    { to: '/landlord/properties/new', label: 'Add Property' },
    { to: '/landlord/inquiries', label: 'Interested Tenants' },
    { to: '/landlord/analytics', label: 'Property Analytics' },
    { to: '/payments', label: 'Payment History' },
    { to: '/notifications', label: unread > 0 ? `Notifications (${unread})` : 'Notifications' },
    { to: '/settings', label: 'Profile Settings' },
  ]

  const tenantTabs: NavTab[] = [
    { to: '/explore', label: 'Explore Homes' },
    { to: '/tenant/saved', label: 'Saved Properties' },
    { to: '/notifications', label: unread > 0 ? `Notifications (${unread})` : 'Notifications' },
    { to: '/payments', label: 'Payment History' },
    { to: '/settings', label: 'Profile Settings' },
  ]

  const tabs = section === 'landlord' ? landlordTabs : section === 'tenant' ? tenantTabs : accountTabs

  const routeHeading = loc.pathname.endsWith('/notifications')
    ? { title: 'Notifications', sub: 'Real-time rental inquiries, listing updates, and payment confirmations.' }
    : loc.pathname.endsWith('/payments')
      ? { title: 'Payment History', sub: 'View Paystack receipts, verify pending checkouts, or manage your Access Pass.' }
      : loc.pathname.endsWith('/settings')
        ? { title: 'Profile Settings', sub: 'Manage your contact details, rental preferences, photo, and verification.' }
        : section === 'landlord'
          ? { title: 'Landlord Tools', sub: 'Create listings, respond to interested tenants, and monitor performance.' }
          : section === 'tenant'
            ? { title: 'Saved Homes', sub: 'Homes you bookmarked while searching across Ghana.' }
            : { title: 'Account & Preferences', sub: 'Manage your profile, notifications, and payments.' }

  return (
    <div className="container section">
      <div className="subnav-head">
        <nav className="crumb-bar" aria-label="Breadcrumb">
          <Link to="/home">Home</Link>
          <span aria-hidden="true">/</span>
          <Link to="/explore">Explore</Link>
          <span aria-hidden="true">/</span>
          <span>{routeHeading.title}</span>
        </nav>
        <h1>{routeHeading.title}</h1>
        <p className="muted" style={{ marginBottom: '1rem', maxWidth: '58ch' }}>
          {routeHeading.sub}
        </p>
        <nav className="subnav" aria-label="Section navigation">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `subnav-link${isActive || (!t.end && loc.pathname.startsWith(`${t.to}/`)) ? ' active' : ''}`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </nav>
      </div>
      <Outlet />
    </div>
  )
}

export function ProtectedRoute({ role }: { role: Role }) {
  const { profile, session, loading, roleDiagnostic, refreshProfile } = useAuth()
  const [refreshing, setRefreshing] = useState(false)

  if (loading) return <PageSkeleton />

  const recheckRole = async () => {
    setRefreshing(true)
    await refreshProfile()
    setRefreshing(false)
  }

  if (role === 'admin' && !isAdminConsoleAccessible()) {
    const reason = getAdminRestrictionReason()
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'unknown'
    const hostOk = !isRestrictedAdminHost()
    const supaOk = isConfigured && isSupabaseUrlLive()
    const supaHost = getSupabaseHostLabel()
    const roleOk = roleDiagnostic.effectiveRole === 'admin' || profile?.role === 'admin'

    return (
      <div className="container section">
        <div className="card admin-restricted-card stack">
          <div className="row" style={{ gap: '.65rem', alignItems: 'center' }}>
            <ShieldAlert size={24} color="var(--flag-red)" />
            <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Admin Console Access Check</h1>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            {reason === 'supabase_disconnected'
              ? 'The ForRent Admin Console exists at /admin, but requires an active connection to your live Supabase project so changes save securely.'
              : 'The ForRent Admin Console (/admin) is locked on localhost and AI Studio preview URLs. Open your published live domain connected to Supabase to manage all 13 admin sections.'}
          </p>

          <div className="admin-diag-list">
            <div className="admin-diag-row">
              {hostOk ? <CheckCircle2 size={16} color="var(--ok)" /> : <XCircle size={16} color="var(--flag-red)" />}
              <div>
                <strong>1. Live Domain</strong>
                <div className="small muted">
                  Current host: <code>{currentHost}</code> {hostOk ? '(Allowed)' : '(Blocked: localhost / preview)'}
                </div>
              </div>
            </div>
            <div className="admin-diag-row">
              {supaOk ? <CheckCircle2 size={16} color="var(--ok)" /> : <XCircle size={16} color="var(--flag-red)" />}
              <div>
                <strong>2. Live Supabase Project</strong>
                <div className="small muted">
                  {supaOk ? `Connected (${supaHost})` : 'Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY'}
                </div>
              </div>
            </div>
            <div className="admin-diag-row">
              {roleOk ? <CheckCircle2 size={16} color="var(--ok)" /> : <XCircle size={16} color="var(--warn)" />}
              <div>
                <strong>3. Admin Role Metadata (Supabase Auth Context)</strong>
                <div className="small muted">
                  {session ? (
                    <>
                      Signed in as <strong>{session.user.email}</strong> ·{' '}
                      <code>profiles.role = {roleDiagnostic.profileRole ?? 'none'}</code>
                      {!roleDiagnostic.userRolesTableMissing &&
                        ` · user_roles.role = ${roleDiagnostic.userRolesRole ?? 'none'}`}
                      {roleDiagnostic.appMetadataRole &&
                        ` · app_metadata.role = ${roleDiagnostic.appMetadataRole}`}
                    </>
                  ) : (
                    'Not signed in yet'
                  )}
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className="small" style={{ fontWeight: 700, marginBottom: '.4rem' }}>
              Available Admin Console Modules on Live Deployment:
            </div>
            <div className="admin-module-grid">
              {ADMIN_NAV.map((item) => (
                <span key={item.to} className="admin-module-chip">
                  <item.icon size={13} />
                  {item.label}
                </span>
              ))}
            </div>
          </div>

          <div className="row" style={{ marginTop: '.3rem' }}>
            <Link to={profile ? '/home' : '/'} className="btn btn-primary btn-sm">
              {profile ? 'Return to Website' : 'Back to Welcome'}
            </Link>
            <button type="button" className="btn btn-ghost btn-sm" onClick={recheckRole} disabled={refreshing}>
              <RefreshCw size={14} />
              {refreshing ? 'Checking…' : 'Recheck role'}
            </button>
            {!profile && (
              <Link to="/login" className="btn btn-ghost btn-sm">
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>
    )
  }

  const guard = AccountGuardContent()
  if (guard.state === 'loading') return <PageSkeleton />
  if (guard.state !== 'ok') return guard.el
  const effectiveRole = roleDiagnostic.effectiveRole ?? guard.profile.role
  if (effectiveRole !== role) {
    return (
      <div className="container section">
        <div className="card admin-restricted-card stack">
          <div className="row" style={{ gap: '.65rem', alignItems: 'center' }}>
            <ShieldAlert size={24} color="var(--warn)" />
            <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Administrator Role Required</h1>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            You are signed in as <strong>{guard.profile.email}</strong>. Current Supabase role
            checks returned: <code>profiles.role = {roleDiagnostic.profileRole ?? 'missing'}</code>
            {!roleDiagnostic.userRolesTableMissing && (
              <>
                , <code>user_roles.role = {roleDiagnostic.userRolesRole ?? 'none'}</code>
              </>
            )}
            {roleDiagnostic.appMetadataRole && (
              <>
                , <code>app_metadata.role = {roleDiagnostic.appMetadataRole}</code>
              </>
            )}
            . For full admin queries &amp; RLS access, ensure <code>role = &apos;admin&apos;</code>{' '}
            is set on your record in <code>public.profiles</code>.
          </p>
          <div className="row">
            <Link to="/home" className="btn btn-primary btn-sm">
              Return to Website
            </Link>
            <button type="button" className="btn btn-ghost btn-sm" onClick={recheckRole} disabled={refreshing}>
              <RefreshCw size={14} />
              {refreshing ? 'Rechecking…' : 'Refresh Role'}
            </button>
            <Link to="/settings" className="btn btn-ghost btn-sm">
              Profile Settings
            </Link>
          </div>
        </div>
      </div>
    )
  }
  return <AdminLayout />
}

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: SlidersHorizontal, end: true, dataTour: TOUR_ANCHORS.ADMIN_NAV_OVERVIEW },
  { to: '/admin/users', label: 'Users', icon: Users, dataTour: TOUR_ANCHORS.ADMIN_NAV_USERS },
  { to: '/admin/tenants', label: 'Tenants', icon: User },
  { to: '/admin/landlords', label: 'Landlords', icon: UserCheck },
  { to: '/admin/properties', label: 'Properties', icon: Building2 },
  { to: '/admin/approvals', label: 'Approvals', icon: ClipboardCheck, dataTour: TOUR_ANCHORS.ADMIN_NAV_APPROVALS },
  { to: '/admin/payments', label: 'Payments', icon: Wallet },
  { to: '/admin/revenue', label: 'Revenue Analytics', icon: TrendingUp },
  { to: '/admin/reports', label: 'Reported Listings', icon: Flag, dataTour: TOUR_ANCHORS.ADMIN_NAV_REPORTS },
  { to: '/admin/announcements', label: 'Notifications', icon: Megaphone },
  { to: '/admin/content', label: 'Content', icon: FileText },
  { to: '/admin/settings', label: 'System Settings', icon: Settings, dataTour: TOUR_ANCHORS.ADMIN_NAV_SETTINGS },
  { to: '/admin/audit', label: 'Audit Logs', icon: ScrollText },
]

export function AdminLayout() {
  const { profile, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const notifs = useNotifications()
  const unread = notifs.data?.filter((n: any) => !n.is_read).length ?? 0
  const loc = useLocation()
  const title =
    ADMIN_NAV.find((n) => (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to)))?.label ??
    'Admin Console'
  const initials = (profile?.full_name ?? 'Admin')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('')
  const quickTabs = ADMIN_NAV.slice(0, 6)

  return (
    <div className="dash">
      <AfricanSymbolsBackground />
      {open && <div className="side-scrim" onClick={() => setOpen(false)} />}
      <aside className={`side${open ? ' open' : ''}`}>
        <Logo to="/home" />
        <span className="badge gold role-pill">Administrator</span>
        {ADMIN_NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} data-tour={n.dataTour} onClick={() => setOpen(false)}>
            <n.icon size={18} />
            {n.label}
          </NavLink>
        ))}
        <div className="spacer" />
        <Link to="/home">
          <HomeIcon size={18} />
          Public site
        </Link>
        <a
          href="#logout"
          onClick={(e) => {
            e.preventDefault()
            signOut()
          }}
        >
          <LogOut size={18} />
          Log out
        </a>
      </aside>

      <div className="dash-main">
        <div className="topbar-wrap">
          <div className="topbar">
            <button
              type="button"
              className="icon-btn menu-btn"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>

            <div className="topbar-title">
              <span className="topbar-role hide-m">Administrator ·</span>
              <h1>{title}</h1>
            </div>

            <div className="hide-m">
              <AccessibilityBar compact />
            </div>
            <ThemeToggle compact />
            <TourLauncher variant="icon" tourId="admin" label="Admin tour" />
            <PWAInstallButton variant="topbar" />

            <Link to="/settings" className="topbar-user hide-m" aria-label="Profile settings">
              <span className="topbar-avatar">{initials || 'A'}</span>
              <span>{profile?.full_name || 'Administrator'}</span>
            </Link>

            <Link
              to="/notifications"
              className="icon-btn bell"
              aria-label={`Notifications, ${unread} unread`}
            >
              <Bell size={18} />
              {unread > 0 && <span className="bell-dot">{unread > 9 ? '9+' : unread}</span>}
            </Link>
          </div>

          <nav className="dash-tabs" aria-label="Quick section tabs">
            {quickTabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) => `dash-tab${isActive ? ' active' : ''}`}
              >
                <t.icon size={15} />
                <span>{t.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="dash-content">
          <Stage3D stageKey={loc.pathname}>
            <Outlet />
          </Stage3D>
        </div>
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, Navigate, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Menu,
  X,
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
  ChevronRight,
  SlidersHorizontal,
  ShieldAlert,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import { useAuth, homeFor } from '../context/AuthContext'
import { useEntitled, useNotifications } from '../lib/hooks'
import { isConfigured } from '../lib/supabase'
import {
  getAdminRestrictionReason,
  getSupabaseHostLabel,
  isAdminConsoleAccessible,
  isRestrictedAdminHost,
  isSupabaseUrlLive,
} from '../lib/adminAccess'
import { Logo, PageSkeleton, Kente } from './Common'
import { GyeNyameBackground, GyeNyameSymbol } from './PaymentBrandMarks'
import { Stage3D } from './Motion3D'
import { PWAInstallButton } from './PWAInstallButton'
import { ThemeToggle } from './ThemeToggle'
import { AccessibilityBar } from './AccessibilityBar'
import type { Role } from '../lib/types'

interface NavTab {
  to: string
  label: string
  end?: boolean
}

function getTopTabs(role?: Role | null): NavTab[] {
  if (role === 'landlord') {
    return [
      { to: '/home', label: 'Home', end: true },
      { to: '/explore', label: 'Explore' },
      { to: '/landlord/properties', label: 'My Properties', end: true },
      { to: '/landlord/properties/new', label: 'Add Property' },
      { to: '/landlord/inquiries', label: 'Inquiries' },
    ]
  }
  if (role === 'admin') {
    return [
      { to: '/home', label: 'Home', end: true },
      { to: '/explore', label: 'Explore' },
      ...(isAdminConsoleAccessible() ? [{ to: '/admin', label: 'Admin Console' }] : []),
      { to: '/contact', label: 'Contact' },
    ]
  }
  return [
    { to: '/home', label: 'Home', end: true },
    { to: '/explore', label: 'Explore' },
    { to: '/tenant/saved', label: 'Saved' },
    { to: '/how-it-works', label: 'How It Works' },
    { to: '/contact', label: 'Contact' },
  ]
}

export function Navbar() {
  const { profile, signOut } = useAuth()
  const notifs = useNotifications()
  const unread = (notifs.data ?? []).filter((n: any) => !n.is_read).length
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const loc = useLocation()

  useEffect(() => {
    setOpen(false)
  }, [loc.pathname])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const tabs = getTopTabs(profile?.role)
  const isTabActive = (to: string, end?: boolean) =>
    end ? loc.pathname === to : loc.pathname === to || loc.pathname.startsWith(`${to}/`)

  return (
    <>
      <header className={`navbar${scrolled ? ' scrolled' : ''}`}>
        <div className="navbar-accent" aria-hidden />
        <div className="navbar-inner">
          <Logo to={profile ? '/home' : '/'} />

          {profile && (
            <nav className="nav-tabs" aria-label="Main navigation">
              {tabs.map((tab) => {
                const active = isTabActive(tab.to, tab.end)
                return (
                  <NavLink
                    key={tab.to}
                    to={tab.to}
                    end={tab.end}
                    className={`nav-tab${active ? ' active' : ''}`}
                  >
                    <span>{tab.label}</span>
                    {active && (
                      <motion.span
                        layoutId="public-nav-indicator"
                        className="nav-tab-bar"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      />
                    )}
                  </NavLink>
                )
              })}
            </nav>
          )}

          <div className="nav-actions">
            <AccessibilityBar compact />
            <ThemeToggle compact />
            <PWAInstallButton variant="nav" />
            {profile ? (
              <>
                {profile.role === 'admin' && isAdminConsoleAccessible() && (
                  <Link
                    to="/admin"
                    className="btn btn-gold btn-sm nav-cta"
                    aria-label="Open Admin Console"
                  >
                    Admin Console
                  </Link>
                )}
                <Link
                  to="/notifications"
                  className="nav-icon-btn"
                  aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
                  title="Notifications"
                >
                  <Bell size={18} />
                  {unread > 0 && <span className="nav-bell-dot">{unread > 9 ? '9+' : unread}</span>}
                </Link>
                <Link
                  to="/settings"
                  className="nav-icon-btn"
                  aria-label="Account settings"
                  title="Profile & payments"
                >
                  <User size={18} />
                </Link>
                <button
                  type="button"
                  className="btn btn-primary btn-sm nav-cta"
                  onClick={signOut}
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link className="nav-login-link" to="/login">
                  Login
                </Link>
                <Link className="btn btn-gold btn-sm nav-cta" to="/signup">
                  Get Started
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="nav-toggle"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={open}
            aria-controls="mobile-top-nav"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="nav-mobile-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setOpen(false)}
            />
            <motion.nav
              id="mobile-top-nav"
              className="nav-mobile-drawer"
              aria-label="Mobile navigation"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {(profile
                ? [
                    ...tabs,
                    { to: '/notifications', label: unread > 0 ? `Notifications (${unread})` : 'Notifications' },
                    { to: '/payments', label: 'Payment History' },
                    { to: '/settings', label: 'Profile Settings' },
                  ]
                : [
                    { to: '/', label: 'Welcome', end: true },
                    { to: '/about', label: 'About ForRent', end: false },
                  ]
              ).map((tab) => (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.end}
                  className={({ isActive }) =>
                    `nav-mobile-link${isActive ? ' active' : ''}`
                  }
                  onClick={() => setOpen(false)}
                >
                  <span>{tab.label}</span>
                  <ChevronRight size={16} opacity={0.5} />
                </NavLink>
              ))}

              <div className="nav-mobile-actions">
                {profile ? (
                  <>
                    {profile.role !== 'admin' && (
                      <Link
                        className="btn btn-gold btn-sm"
                        to="/pay"
                        onClick={() => setOpen(false)}
                      >
                        Access Pass
                      </Link>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={profile.role === 'admin' ? { gridColumn: '1 / -1' } : undefined}
                      onClick={() => {
                        setOpen(false)
                        signOut()
                      }}
                    >
                      Log out
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      className="btn btn-ghost btn-sm"
                      to="/login"
                      onClick={() => setOpen(false)}
                    >
                      Login
                    </Link>
                    <Link
                      className="btn btn-gold btn-sm"
                      to="/signup"
                      onClick={() => setOpen(false)}
                    >
                      Get Started
                    </Link>
                  </>
                )}
                <PWAInstallButton variant="mobile" />
                <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '.5rem', justifyContent: 'space-between', alignItems: 'center' }}>
                  <AccessibilityBar />
                  <ThemeToggle />
                </div>
              </div>
            </motion.nav>
          </>
        )}
      </AnimatePresence>
    </>
  )
}

export function Footer() {
  const { profile } = useAuth()
  return (
    <footer className="footer">
      <Kente thick />
      <GyeNyameSymbol className="footer-gye-nyame" />
      <div className="container cols">
        <div>
          <Logo to={profile ? '/home' : '/'} />
          <p className="small" style={{ marginTop: '.8rem', maxWidth: '32ch' }}>
            Rental homes across Ghana. Simple flat access fees with secure payments handled by
            Paystack.
          </p>
        </div>
        <div>
          <h4>Platform</h4>
          <Link to="/">Welcome</Link>
          {profile ? (
            <>
              <Link to="/explore">Explore properties</Link>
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
          {profile ? (
            <>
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
        © {new Date().getFullYear()} ForRent. Prices in Ghanaian Cedi (GH₵).
      </div>
    </footer>
  )
}

export function PublicLayout() {
  const loc = useLocation()
  return (
    <>
      <GyeNyameBackground subtle />
      <Navbar />
      <main id="main-content" tabIndex={-1} className="with-nav">
        <AnimatePresence mode="wait">
          <Stage3D stageKey={loc.pathname}>
            <Outlet />
          </Stage3D>
        </AnimatePresence>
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

/** Enforces account sign-in AND active Paystack website access before entering the site. */
export function RequireAccess() {
  const guard = AccountGuardContent()
  const { entitled, loading: subLoading } = useEntitled()
  const loc = useLocation()

  if (guard.state === 'loading') return <PageSkeleton />
  if (guard.state !== 'ok') return guard.el
  if (isConfigured && subLoading) return <PageSkeleton />
  if (isConfigured && !entitled) {
    return <Navigate to="/pay" state={{ from: `${loc.pathname}${loc.search}` }} replace />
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

/** Clean, non-dashboard shell with top horizontal sub-navigation for account & landlord tools. */
export function AccountShell({ section }: { section: 'account' | 'landlord' | 'tenant' }) {
  const { profile } = useAuth()
  const loc = useLocation()

  const accountTabs: NavTab[] = [
    { to: '/settings', label: 'Profile Settings' },
    { to: '/notifications', label: 'Notifications' },
    { to: '/payments', label: 'Payment History' },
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
    { to: '/payments', label: 'Payments' },
    { to: '/settings', label: 'Profile' },
  ]

  const tenantTabs: NavTab[] = [
    { to: '/explore', label: 'Find a House' },
    { to: '/tenant/saved', label: 'Saved Properties' },
    { to: '/notifications', label: 'Notifications' },
    { to: '/payments', label: 'Payment History' },
    { to: '/pay', label: 'Access Pass' },
    { to: '/settings', label: 'Profile Settings' },
  ]

  const tabs = section === 'landlord' ? landlordTabs : section === 'tenant' ? tenantTabs : accountTabs
  const heading =
    section === 'landlord'
      ? 'Landlord Tools'
      : section === 'tenant'
        ? 'Saved Homes'
        : 'Account & Preferences'

  return (
    <div className="container section">
      <div className="subnav-head">
        <h1>{heading}</h1>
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
  const { profile, session } = useAuth()
  if (role === 'admin' && !isAdminConsoleAccessible()) {
    const reason = getAdminRestrictionReason()
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'unknown'
    const hostOk = !isRestrictedAdminHost()
    const supaOk = isConfigured && isSupabaseUrlLive()
    const supaHost = getSupabaseHostLabel()
    const roleOk = profile?.role === 'admin'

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
              : 'The ForRent Admin Console (/admin) is intentionally locked on localhost and AI Studio preview URLs. Deploy to your live domain connected to Supabase to manage all 13 admin sections.'}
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
                <strong>3. Admin Account Role</strong>
                <div className="small muted">
                  {profile
                    ? `${profile.email} · current role: ${profile.role}`
                    : session
                      ? `${session.user.email} · profile missing in public.profiles`
                      : 'Not signed in yet'}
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
  if (guard.profile.role !== role) {
    return (
      <div className="container section">
        <div className="card admin-restricted-card stack">
          <div className="row" style={{ gap: '.65rem', alignItems: 'center' }}>
            <ShieldAlert size={24} color="var(--warn)" />
            <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Administrator Role Required</h1>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            You are signed in as <strong>{guard.profile.email}</strong>, whose current role in
            Supabase is <code>{guard.profile.role}</code>. Set <code>role = &apos;admin&apos;</code>{' '}
            for this account in Supabase <code>public.profiles</code> (or sign in with your admin
            account) to enter the Admin Console.
          </p>
          <div className="row">
            <Link to="/home" className="btn btn-primary btn-sm">
              Return to Website
            </Link>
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
  { to: '/admin', label: 'Overview', icon: SlidersHorizontal, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/tenants', label: 'Tenants', icon: User },
  { to: '/admin/landlords', label: 'Landlords', icon: UserCheck },
  { to: '/admin/properties', label: 'Properties', icon: Building2 },
  { to: '/admin/approvals', label: 'Approvals', icon: ClipboardCheck },
  { to: '/admin/payments', label: 'Payments', icon: Wallet },
  { to: '/admin/revenue', label: 'Revenue Analytics', icon: TrendingUp },
  { to: '/admin/reports', label: 'Reported Listings', icon: Flag },
  { to: '/admin/announcements', label: 'Notifications', icon: Megaphone },
  { to: '/admin/content', label: 'Content', icon: FileText },
  { to: '/admin/settings', label: 'System Settings', icon: Settings },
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
      <GyeNyameBackground subtle />
      {open && <div className="side-scrim" onClick={() => setOpen(false)} />}
      <aside className={`side${open ? ' open' : ''}`}>
        <Logo to="/home" />
        <span className="badge gold role-pill">Administrator</span>
        {ADMIN_NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setOpen(false)}>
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
          <AnimatePresence mode="wait">
            <Stage3D stageKey={loc.pathname}>
              <Outlet />
            </Stage3D>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

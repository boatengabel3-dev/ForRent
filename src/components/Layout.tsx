import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, Navigate, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Menu,
  X,
  Bell,
  LogOut,
  Home as HomeIcon,
  Search,
  Heart,
  CreditCard,
  User,
  LayoutDashboard,
  Building2,
  Plus,
  BarChart3,
  MessageSquare,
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
  Receipt,
  ChevronRight,
} from 'lucide-react'
import { useAuth, homeFor } from '../context/AuthContext'
import { useNotifications } from '../lib/hooks'
import { Logo, PageSkeleton, Kente } from './Common'
import { PWAInstallButton } from './PWAInstallButton'
import type { Role } from '../lib/types'

const PUBLIC_TABS = [
  { to: '/home', label: 'Home', end: true },
  { to: '/explore', label: 'Explore', end: false },
  { to: '/how-it-works', label: 'How It Works', end: false },
  { to: '/about', label: 'About', end: false },
  { to: '/contact', label: 'Contact', end: false },
] as const

export function Navbar() {
  const { profile, signOut } = useAuth()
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

  const isTabActive = (to: string, end: boolean) =>
    end ? loc.pathname === to : loc.pathname === to || loc.pathname.startsWith(`${to}/`)

  return (
    <>
      <header className={`navbar${scrolled ? ' scrolled' : ''}`}>
        <div className="navbar-accent" aria-hidden />
        <div className="navbar-inner">
          <Logo to={profile ? '/home' : '/'} />

          {profile && (
            <nav className="nav-tabs" aria-label="Main navigation">
              {PUBLIC_TABS.map((tab) => {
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
            <PWAInstallButton variant="nav" />
            {profile ? (
              <>
                <Link className="nav-login-link" to={homeFor(profile.role)}>
                  Dashboard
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
                ? PUBLIC_TABS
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
                    <Link
                      className="btn btn-primary btn-sm"
                      to={homeFor(profile.role)}
                      onClick={() => setOpen(false)}
                    >
                      Dashboard
                    </Link>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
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
      <div className="container cols">
        <div>
          <Logo to={profile ? '/home' : '/'} />
          <p className="small" style={{ marginTop: '.8rem', maxWidth: '32ch' }}>
            Rental homes across Ghana. Tenants pay once to search, landlords pay once per listing.
            Payments are processed by Paystack.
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
  return (
    <>
      <Navbar />
      <main className="with-nav">
        <Outlet />
      </main>
      <Footer />
    </>
  )
}

export function RequireAuth() {
  const { session, profile, loading, profileMissing, refreshProfile, signOut } = useAuth()
  const loc = useLocation()
  if (loading) return <PageSkeleton />
  if (!session) return <Navigate to="/login" state={{ from: `${loc.pathname}${loc.search}` }} replace />
  if (!profile && profileMissing) {
    return (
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
    )
  }
  if (!profile) return <PageSkeleton />
  if (profile.account_status === 'suspended') {
    return (
      <div className="container section">
        <div className="alert bad">
          This account has been suspended. Please contact support.
        </div>
      </div>
    )
  }
  return <Outlet />
}

export function ProtectedRoute({ role }: { role: Role }) {
  const { session, profile, loading, profileMissing, refreshProfile, signOut } = useAuth()
  const loc = useLocation()
  if (loading) return <PageSkeleton />
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />
  if (!profile && profileMissing) {
    return (
      <div className="container section">
        <div className="card stack" style={{ maxWidth: 520, marginInline: 'auto' }}>
          <h2>Profile not ready</h2>
          <p className="alert bad">
            Signed in as {session.user.email}, but your profile record is missing in Supabase.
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
    )
  }
  if (!profile) return <PageSkeleton />
  if (profile.account_status === 'suspended') {
    return (
      <div className="container section">
        <div className="alert bad">
          This account has been suspended. Please contact support.
        </div>
      </div>
    )
  }
  if (profile.role !== role) return <Navigate to={homeFor(profile.role)} replace />
  return <DashboardLayout role={role} />
}

const NAV: Record<Role, { to: string; label: string; icon: any; end?: boolean }[]> = {
  tenant: [
    { to: '/tenant', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/tenant/find', label: 'Find a House', icon: Search },
    { to: '/tenant/saved', label: 'Saved Properties', icon: Heart },
    { to: '/tenant/subscription', label: 'Payment & Access', icon: CreditCard },
    { to: '/tenant/payments', label: 'Payment History', icon: Receipt },
    { to: '/tenant/notifications', label: 'Notifications', icon: Bell },
    { to: '/tenant/settings', label: 'Profile Settings', icon: User },
  ],
  landlord: [
    { to: '/landlord', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/landlord/properties/new', label: 'Add Property', icon: Plus },
    { to: '/landlord/properties', label: 'My Properties', icon: Building2, end: true },
    { to: '/landlord/analytics', label: 'Property Analytics', icon: BarChart3 },
    { to: '/landlord/inquiries', label: 'Interested Tenants', icon: MessageSquare },
    { to: '/landlord/payments', label: 'Payment History', icon: Receipt },
    { to: '/landlord/notifications', label: 'Notifications', icon: Bell },
    { to: '/landlord/settings', label: 'Profile Settings', icon: User },
  ],
  admin: [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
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
  ],
}

const TOP_QUICK_TABS: Record<Role, number> = {
  tenant: 5,
  landlord: 5,
  admin: 6,
}

export function DashboardLayout({ role }: { role: Role }) {
  const { profile, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const notifs = useNotifications()
  const unread = notifs.data?.filter((n: any) => !n.is_read).length ?? 0
  const loc = useLocation()
  const title =
    NAV[role].find((n) => (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to)))
      ?.label ?? 'Dashboard'
  const roleLabel =
    role === 'admin' ? 'Administrator' : role === 'landlord' ? 'Landlord' : 'Tenant'
  const initials = (profile?.full_name ?? roleLabel)
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('')
  const quickTabs = NAV[role].slice(0, TOP_QUICK_TABS[role])

  return (
    <div className="dash">
      {open && <div className="side-scrim" onClick={() => setOpen(false)} />}
      <aside className={`side${open ? ' open' : ''}`}>
        <Logo to="/home" />
        <span className="badge gold role-pill">{roleLabel}</span>
        {NAV[role].map((n) => (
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
              <span className="topbar-role hide-m">{roleLabel} ·</span>
              <h1>{title}</h1>
            </div>

            <PWAInstallButton variant="topbar" />

            <Link
              to={`/${role}/settings`}
              className="topbar-user hide-m"
              aria-label="Profile settings"
            >
              <span className="topbar-avatar">{initials || 'F'}</span>
              <span>{profile?.full_name || roleLabel}</span>
            </Link>

            <Link
              to={`/${role}/notifications`}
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
          <Outlet />
        </div>
      </div>
    </div>
  )
}

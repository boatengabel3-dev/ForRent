import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell,
  Bookmark,
  Building2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Compass,
  HelpCircle,
  Home as HomeIcon,
  Lightbulb,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Mic,
  PlusSquare,
  Settings,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useRegion } from '../context/RegionContext'
import { useNotifications } from '../lib/hooks'
import { isAdminConsoleAccessible } from '../lib/adminAccess'
import { Logo } from './Common'
import { PWAInstallButton } from './PWAInstallButton'
import { ThemeToggle } from './ThemeToggle'
import { AccessibilityBar } from './AccessibilityBar'
import type { Role } from '../lib/types'

interface NavItem {
  to: string
  label: string
  shortLabel?: string
  desc?: string
  icon: typeof HomeIcon
  end?: boolean
  badge?: number
}

function getDesktopPrimaryTabs(role?: Role | null): { to: string; label: string; end?: boolean }[] {
  if (role === 'landlord') {
    return [
      { to: '/home', label: 'Home', end: true },
      { to: '/explore', label: 'Explore' },
      { to: '/landlord/properties', label: 'My Properties' },
      { to: '/saved', label: 'Saved' },
      { to: '/payments', label: 'Payments' },
      { to: '/contact', label: 'Contact' },
    ]
  }
  if (role === 'admin') {
    return [
      { to: '/home', label: 'Home', end: true },
      { to: '/explore', label: 'Explore' },
      { to: '/saved', label: 'Saved' },
      { to: '/payments', label: 'Payments' },
      { to: '/contact', label: 'Contact' },
    ]
  }
  return [
    { to: '/home', label: 'Home', end: true },
    { to: '/explore', label: 'Explore' },
    { to: '/saved', label: 'Saved' },
    { to: '/payments', label: 'Payments' },
    { to: '/contact', label: 'Contact' },
  ]
}

export function NavigationMenu() {
  const { profile, signOut } = useAuth()
  const { selectedRegion } = useRegion()
  const notifs = useNotifications()
  const unread = (notifs.data ?? []).filter((n: any) => !n.is_read).length

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [aiChatOpen, setAiChatOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const loc = useLocation()

  useEffect(() => {
    setDrawerOpen(false)
    setAccountOpen(false)
  }, [loc.pathname])

  useEffect(() => {
    let prev = window.scrollY > 24
    setScrolled(prev)
    const onScroll = () => {
      const next = window.scrollY > 24
      if (next !== prev) {
        prev = next
        setScrolled(next)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const onOpen = () => setAiChatOpen(true)
    const onClose = () => setAiChatOpen(false)
    window.addEventListener('forrent:open-twi-guide', onOpen)
    window.addEventListener('forrent:close-twi-guide', onClose)
    return () => {
      window.removeEventListener('forrent:open-twi-guide', onOpen)
      window.removeEventListener('forrent:close-twi-guide', onClose)
    }
  }, [])

  useEffect(() => {
    if (!drawerOpen && !accountOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false)
        setAccountOpen(false)
      }
    }
    const onClickOutside = (e: MouseEvent) => {
      if (
        accountOpen &&
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setAccountOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onClickOutside)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onClickOutside)
    }
  }, [drawerOpen, accountOpen])

  useEffect(() => {
    if (!drawerOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [drawerOpen])

  const desktopTabs = getDesktopPrimaryTabs(profile?.role)
  const isTabActive = (to: string, end?: boolean) =>
    end ? loc.pathname === to : loc.pathname === to || loc.pathname.startsWith(`${to}/`)

  const firstName = profile?.full_name?.trim().split(/\s+/)[0] || 'Account'
  const initials = (profile?.full_name || profile?.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')

  const coreDestinations: NavItem[] = [
    { to: '/home', label: 'Home', desc: 'Overview & your region feed', icon: HomeIcon, end: true },
    { to: '/explore', label: 'Explore', desc: 'Search houses, prices & map', icon: Compass },
    { to: '/saved', label: 'Saved Properties', desc: 'Bookmarked homes & compare', icon: Bookmark },
    { to: '/contact', label: 'Contact', desc: 'Support & enquiries', icon: MessageSquare },
    {
      to: '/notifications',
      label: 'Alerts',
      desc: 'Inquiries & listing alerts',
      icon: Bell,
      badge: unread,
    },
    { to: '/payments', label: 'Payment History', desc: 'Paystack receipts & pass', icon: Wallet },
    { to: '/settings', label: 'Profile Settings', desc: 'Contact info, photo & ID', icon: User },
  ]

  const roleDestinations: NavItem[] =
    profile?.role === 'landlord'
      ? [
          { to: '/landlord/properties', label: 'My Properties', icon: Building2, end: true },
          { to: '/landlord/properties/new', label: 'Add Property', icon: PlusSquare },
        ]
      : []

  const savedDest = profile?.role === 'landlord' ? '/landlord/properties' : '/saved'
  const savedLabel = profile?.role === 'landlord' ? 'Listings' : 'Saved'

  const aiChatActive = aiChatOpen || isTabActive('/ai-chat')
  const exploreActive = !aiChatActive && (isTabActive('/home', true) || isTabActive('/explore'))
  const savedActive =
    !aiChatActive &&
    (isTabActive(savedDest) || (profile?.role !== 'landlord' && isTabActive('/tenant/saved')))
  const alertsActive = !aiChatActive && isTabActive('/notifications')
  const profileActive = !aiChatActive && (isTabActive('/settings') || isTabActive('/payments') || isTabActive('/regions'))

  const overHero = loc.pathname === '/home' && !scrolled

  return (
    <>
      <header className={`navbar${scrolled ? ' scrolled' : ''}${overHero ? ' on-hero' : ''}`}>
        <div className="navbar-accent" aria-hidden />
        <div className="navbar-inner">
          <Logo to={profile ? '/home' : '/'} />

          {profile && (
            <nav className="nav-tabs" aria-label="Main navigation">
              {desktopTabs.map((tab) => {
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
                    Admin
                  </Link>
                )}

                <Link
                  to="/ai-chat"
                  className={`nav-icon-btn${aiChatActive ? ' active' : ''}`}
                  aria-label="ForRent AI Chat"
                  title="ForRent AI Chat (Twi & English)"
                >
                  <Lightbulb size={18} />
                </Link>

                <Link
                  to="/notifications"
                  className={`nav-icon-btn${isTabActive('/notifications') ? ' active' : ''}`}
                  aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
                  title="Notifications"
                >
                  <Bell size={18} />
                  {unread > 0 && <span className="nav-bell-dot">{unread > 9 ? '9+' : unread}</span>}
                </Link>

                <div className="nav-account-wrap" ref={accountMenuRef}>
                  <button
                    type="button"
                    className={`nav-account-btn${
                      isTabActive('/settings') || isTabActive('/payments') ? ' active' : ''
                    }`}
                    onClick={() => setAccountOpen((v) => !v)}
                    aria-expanded={accountOpen}
                    aria-haspopup="menu"
                  >
                    <span className="nav-avatar" aria-hidden="true">
                      {profile.avatar_url ? (
                        <img
                          src={profile.avatar_url}
                          alt=""
                          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8 }}
                        />
                      ) : (
                        initials
                      )}
                    </span>
                    <span className="nav-account-name">{firstName}</span>
                    <ChevronDown
                      size={14}
                      style={{
                        transform: accountOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform .18s ease',
                      }}
                    />
                  </button>

                  <AnimatePresence>
                    {accountOpen && (
                      <motion.div
                        className="nav-account-menu"
                        role="menu"
                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      >
                        <div className="nav-account-head">
                          <strong>{profile.full_name}</strong>
                          <span className="small muted">{profile.email}</span>
                        </div>
                        <Link to="/settings" className="nav-account-item" role="menuitem">
                          <Settings size={16} />
                          <span>Profile Settings</span>
                        </Link>
                        <Link to="/payments" className="nav-account-item" role="menuitem">
                          <Wallet size={16} />
                          <span>Payment History</span>
                        </Link>
                        <Link to="/notifications" className="nav-account-item" role="menuitem">
                          <Bell size={16} />
                          <span>Alerts{unread > 0 ? ` (${unread})` : ''}</span>
                        </Link>
                        <Link to="/contact" className="nav-account-item" role="menuitem">
                          <MessageSquare size={16} />
                          <span>Contact Support</span>
                        </Link>
                        <Link to="/regions" className="nav-account-item" role="menuitem">
                          <MapPin size={16} />
                          <span>Region: {selectedRegion || 'All of Ghana'}</span>
                        </Link>
                        <Link
                          to="/ai-chat"
                          className="nav-account-item"
                          role="menuitem"
                          onClick={() => setAccountOpen(false)}
                        >
                          <Mic size={16} />
                          <span>ForRent AI · Twi Guide</span>
                        </Link>
                        <Link
                          to="/guide"
                          className="nav-account-item"
                          role="menuitem"
                          onClick={() => setAccountOpen(false)}
                        >
                          <HelpCircle size={16} />
                          <span>User &amp; Booking Guide</span>
                        </Link>
                        {profile.role !== 'admin' && (
                          <Link to="/pay" className="nav-account-item" role="menuitem">
                            <ClipboardCheck size={16} />
                            <span>Access Pass</span>
                          </Link>
                        )}
                        <div className="nav-account-sep" />
                        <button
                          type="button"
                          className="nav-account-item danger"
                          role="menuitem"
                          onClick={signOut}
                        >
                          <LogOut size={16} />
                          <span>Log out</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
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

          <div className="nav-mobile-right">
            <button
              type="button"
              className="nav-toggle"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={drawerOpen}
              aria-controls="mobile-unified-menu"
            >
              {drawerOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              className="nav-mobile-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.nav
              id="mobile-unified-menu"
              className="nav-mobile-drawer"
              aria-label="Mobile navigation"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {profile ? (
                <>
                  {coreDestinations.map((item) => {
                    const active = isTabActive(item.to, item.end)
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={`nav-mobile-link${active ? ' active' : ''}`}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <span className="row" style={{ gap: '.6rem' }}>
                          <item.icon size={17} />
                          <span>
                            {item.label}
                            {item.badge && item.badge > 0 ? ` (${item.badge})` : ''}
                          </span>
                        </span>
                        <ChevronRight size={16} opacity={0.5} />
                      </NavLink>
                    )
                  })}

                  {roleDestinations.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) => `nav-mobile-link${isActive ? ' active' : ''}`}
                      onClick={() => setDrawerOpen(false)}
                    >
                      <span className="row" style={{ gap: '.6rem' }}>
                        <item.icon size={17} />
                        <span>{item.label}</span>
                      </span>
                      <ChevronRight size={16} opacity={0.5} />
                    </NavLink>
                  ))}

                  <Link
                    to="/regions"
                    className="nav-mobile-link"
                    onClick={() => setDrawerOpen(false)}
                  >
                    <span className="row" style={{ gap: '.6rem' }}>
                      <MapPin size={17} />
                      <span>Region: {selectedRegion || 'All 16 Regions'}</span>
                    </span>
                    <span className="small muted">Change</span>
                  </Link>
                  <Link
                    to="/ai-chat"
                    className="nav-mobile-link"
                    onClick={() => setDrawerOpen(false)}
                  >
                    <span className="row" style={{ gap: '.6rem' }}>
                      <Mic size={17} />
                      <span>ForRent AI (Hello ForRent)</span>
                    </span>
                    <ChevronRight size={16} opacity={0.5} />
                  </Link>
                  <NavLink
                    to="/guide"
                    className={({ isActive }) => `nav-mobile-link${isActive ? ' active' : ''}`}
                    onClick={() => setDrawerOpen(false)}
                  >
                    <span className="row" style={{ gap: '.6rem' }}>
                      <HelpCircle size={17} />
                      <span>User &amp; Booking Guide</span>
                    </span>
                    <ChevronRight size={16} opacity={0.5} />
                  </NavLink>

                  {profile.role === 'admin' && isAdminConsoleAccessible() && (
                    <Link
                      to="/admin"
                      className="nav-mobile-link"
                      onClick={() => setDrawerOpen(false)}
                    >
                      <span className="row" style={{ gap: '.6rem' }}>
                        <ClipboardCheck size={17} />
                        <span>Admin Console</span>
                      </span>
                      <ChevronRight size={16} opacity={0.5} />
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <NavLink
                    to="/"
                    end
                    className={({ isActive }) => `nav-mobile-link${isActive ? ' active' : ''}`}
                    onClick={() => setDrawerOpen(false)}
                  >
                    <span>Welcome</span>
                    <ChevronRight size={16} opacity={0.5} />
                  </NavLink>
                  <NavLink
                    to="/guide"
                    className={({ isActive }) => `nav-mobile-link${isActive ? ' active' : ''}`}
                    onClick={() => setDrawerOpen(false)}
                  >
                    <span>User &amp; Booking Guide</span>
                    <ChevronRight size={16} opacity={0.5} />
                  </NavLink>
                  <NavLink
                    to="/about"
                    className={({ isActive }) => `nav-mobile-link${isActive ? ' active' : ''}`}
                    onClick={() => setDrawerOpen(false)}
                  >
                    <span>About ForRent</span>
                    <ChevronRight size={16} opacity={0.5} />
                  </NavLink>
                </>
              )}

              <div className="nav-mobile-actions">
                {profile ? (
                  <>
                    {profile.role !== 'admin' && (
                      <Link
                        className="btn btn-gold btn-sm"
                        to="/pay"
                        onClick={() => setDrawerOpen(false)}
                      >
                        Access Pass
                      </Link>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={profile.role === 'admin' ? { gridColumn: '1 / -1' } : undefined}
                      onClick={() => {
                        setDrawerOpen(false)
                        signOut()
                      }}
                    >
                      <LogOut size={15} />
                      Log out
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      className="btn btn-ghost btn-sm"
                      to="/login"
                      onClick={() => setDrawerOpen(false)}
                    >
                      Login
                    </Link>
                    <Link
                      className="btn btn-gold btn-sm"
                      to="/signup"
                      onClick={() => setDrawerOpen(false)}
                    >
                      Get Started
                    </Link>
                  </>
                )}
                <PWAInstallButton variant="mobile" />
                <div className="row" style={{ gridColumn: '1 / -1', justifyContent: 'space-between', flexWrap: 'wrap', gap: '.5rem' }}>
                  <AccessibilityBar />
                  <ThemeToggle />
                </div>
              </div>
            </motion.nav>
          </>
        )}
      </AnimatePresence>

      {/* Formal docked mobile footer tab bar */}
      {profile && (
        <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
          <NavLink
            to="/home"
            end
            className={`mbn-item${exploreActive ? ' active' : ''}`}
          >
            {exploreActive && <span className="mbn-active-bar" aria-hidden="true" />}
            <HomeIcon size={20} strokeWidth={exploreActive ? 2.2 : 1.75} />
            <span>Home</span>
          </NavLink>

          <NavLink
            to={savedDest}
            className={`mbn-item${savedActive ? ' active' : ''}`}
          >
            {savedActive && <span className="mbn-active-bar" aria-hidden="true" />}
            <Bookmark size={20} strokeWidth={savedActive ? 2.2 : 1.75} />
            <span>{savedLabel}</span>
          </NavLink>

          <NavLink
            to="/ai-chat"
            className={`mbn-item${aiChatActive ? ' active' : ''}`}
            aria-label="Open ForRent AI Chat"
          >
            {aiChatActive && <span className="mbn-active-bar" aria-hidden="true" />}
            <Lightbulb size={20} strokeWidth={aiChatActive ? 2.2 : 1.75} />
            <span>AI Chat</span>
          </NavLink>

          <NavLink
            to="/notifications"
            className={`mbn-item${alertsActive ? ' active' : ''}`}
          >
            {alertsActive && <span className="mbn-active-bar" aria-hidden="true" />}
            <span className="mbn-icon-wrap">
              <Bell size={20} strokeWidth={alertsActive ? 2.2 : 1.75} />
              {unread > 0 && <span className="mbn-dot">{unread > 9 ? '9+' : unread}</span>}
            </span>
            <span>Alerts</span>
          </NavLink>

          <NavLink
            to="/settings"
            className={`mbn-item${profileActive ? ' active' : ''}`}
          >
            {profileActive && <span className="mbn-active-bar" aria-hidden="true" />}
            <User size={20} strokeWidth={profileActive ? 2.2 : 1.75} />
            <span>Profile</span>
          </NavLink>
        </nav>
      )}
    </>
  )
}

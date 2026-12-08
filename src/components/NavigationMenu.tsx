import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell,
  Bookmark,
  Building2,
  ChevronRight,
  Compass,
  CreditCard,
  HelpCircle,
  Home as HomeIcon,
  Lightbulb,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Mic,
  PlayCircle,
  PlusSquare,
  Settings,
  ShieldCheck,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useRegion } from '../context/RegionContext'
import { useNotifications } from '../lib/hooks'
import { isAdminConsoleAccessible } from '../lib/adminAccess'
import { useTour } from '../features/tour/useTour'
import { Logo } from './Common'
import { PWAInstallButton } from './PWAInstallButton'
import { ThemeToggle } from './ThemeToggle'
import { AccessibilityBar } from './AccessibilityBar'
import { TOUR_ANCHORS } from '../features/tour/anchors'
import type { Role } from '../lib/types'

interface DropdownSubItem {
  to: string
  label: string
}

interface DesktopTabConfig {
  key: string
  to: string
  label: string
  end?: boolean
  dataTour?: string
  submenu: DropdownSubItem[]
}

function getDesktopPrimaryTabs(role?: Role | null, unread = 0): DesktopTabConfig[] {
  const homeSub: DropdownSubItem[] = [
    { to: '/home', label: 'Region Feed' },
    { to: '/regions', label: 'All 16 Regions' },
    { to: '/guide', label: 'Booking Guide' },
  ]

  const exploreSub: DropdownSubItem[] = [
    { to: '/explore?all=1', label: 'All Listings' },
    { to: '/explore?view=map', label: 'Map View' },
    { to: '/explore-cities', label: 'By City' },
  ]

  const paymentsSub: DropdownSubItem[] = [
    { to: '/payments', label: 'Payment History' },
    { to: '/pay', label: 'Access Pass' },
  ]

  const contactSub: DropdownSubItem[] = [
    { to: '/contact', label: 'Support' },
    { to: '/help', label: 'Help Centre' },
    { to: '/faq', label: 'FAQ' },
    { to: '/about', label: 'About' },
  ]

  if (role === 'landlord') {
    return [
      { key: 'home', to: '/home', label: 'Home', end: true, dataTour: TOUR_ANCHORS.NAV_HOME, submenu: homeSub },
      { key: 'explore', to: '/explore', label: 'Explore', dataTour: TOUR_ANCHORS.NAV_EXPLORE, submenu: exploreSub },
      {
        key: 'my-properties',
        to: '/landlord/properties',
        label: 'My Properties',
        dataTour: TOUR_ANCHORS.NAV_MY_PROPERTIES,
        submenu: [
          { to: '/landlord/properties', label: 'My Listings' },
          { to: '/landlord/properties/new', label: 'Add Property' },
          { to: '/landlord/inquiries', label: 'Inquiries' },
          { to: '/landlord/analytics', label: 'Analytics' },
        ],
      },
      { key: 'payments', to: '/payments', label: 'Payments', dataTour: TOUR_ANCHORS.NAV_PAYMENTS, submenu: paymentsSub },
      { key: 'contact', to: '/contact', label: 'Contact', submenu: contactSub },
    ]
  }

  return [
    { key: 'home', to: '/home', label: 'Home', end: true, dataTour: TOUR_ANCHORS.NAV_HOME, submenu: homeSub },
    { key: 'explore', to: '/explore', label: 'Explore', dataTour: TOUR_ANCHORS.NAV_EXPLORE, submenu: exploreSub },
    {
      key: 'saved',
      to: '/saved',
      label: 'Saved',
      dataTour: TOUR_ANCHORS.NAV_SAVED,
      submenu: [
        { to: '/saved', label: 'Saved Homes' },
        { to: '/payments', label: 'Payments' },
        { to: '/notifications', label: unread > 0 ? `Alerts (${unread})` : 'Alerts' },
      ],
    },
    { key: 'payments', to: '/payments', label: 'Payments', dataTour: TOUR_ANCHORS.NAV_PAYMENTS, submenu: paymentsSub },
    { key: 'contact', to: '/contact', label: 'Contact', submenu: contactSub },
  ]
}

export function NavigationMenu() {
  const { profile, signOut } = useAuth()
  const { selectedRegion } = useRegion()
  const { startTour } = useTour()
  const notifs = useNotifications()
  const unread = (notifs.data ?? []).filter((n: any) => !n.is_read).length

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [openNavMenu, setOpenNavMenu] = useState<string | null>(null)
  const [aiChatOpen, setAiChatOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  const navBarRef = useRef<HTMLElement>(null)
  const hoverCloseTimer = useRef<number | null>(null)
  const loc = useLocation()

  useEffect(() => {
    setDrawerOpen(false)
    setOpenNavMenu(null)
  }, [loc.pathname, loc.search])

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
    if (!drawerOpen && !openNavMenu) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false)
        setOpenNavMenu(null)
      }
    }
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (openNavMenu && navBarRef.current && !navBarRef.current.contains(target)) {
        setOpenNavMenu(null)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onClickOutside)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onClickOutside)
    }
  }, [drawerOpen, openNavMenu])

  useEffect(() => {
    if (!drawerOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [drawerOpen])

  useEffect(() => {
    return () => {
      if (hoverCloseTimer.current) window.clearTimeout(hoverCloseTimer.current)
    }
  }, [])

  const openMenu = (key: string) => {
    if (hoverCloseTimer.current) {
      window.clearTimeout(hoverCloseTimer.current)
      hoverCloseTimer.current = null
    }
    setOpenNavMenu(key)
  }

  const scheduleCloseMenu = () => {
    if (hoverCloseTimer.current) window.clearTimeout(hoverCloseTimer.current)
    hoverCloseTimer.current = window.setTimeout(() => {
      setOpenNavMenu(null)
    }, 110)
  }

  const desktopTabs = getDesktopPrimaryTabs(profile?.role, unread)
  const isTabActive = (to: string, end?: boolean) =>
    end ? loc.pathname === to : loc.pathname === to || loc.pathname.startsWith(`${to}/`)

  const initials = (profile?.full_name || profile?.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')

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
        <div className="navbar-inner">
          <Logo to={profile ? '/home' : '/'} />

          {profile && (
            <nav
              ref={navBarRef}
              className="nav-tabs"
              aria-label="Main navigation"
              onMouseLeave={scheduleCloseMenu}
            >
              {desktopTabs.map((tab) => {
                const active = isTabActive(tab.to, tab.end)
                const isOpen = openNavMenu === tab.key
                return (
                  <div
                    key={tab.key}
                    className={`nav-tab-group${isOpen ? ' is-open' : ''}`}
                    onMouseEnter={() => openMenu(tab.key)}
                    onFocus={() => openMenu(tab.key)}
                    onBlur={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setOpenNavMenu((curr) => (curr === tab.key ? null : curr))
                      }
                    }}
                  >
                    <NavLink
                      to={tab.to}
                      end={tab.end}
                      data-tour={tab.dataTour}
                      className={`nav-tab${active ? ' active' : ''}`}
                      aria-expanded={isOpen}
                      aria-haspopup="menu"
                      onClick={() => setOpenNavMenu(null)}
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

                    <AnimatePresence>
                      {isOpen && (
                        <motion.div
                          className="nav-dropdown"
                          role="menu"
                          aria-label={`${tab.label} submenu`}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                          onMouseEnter={() => openMenu(tab.key)}
                        >
                          {tab.submenu.map((sub) => (
                            <Link
                              key={sub.to}
                              to={sub.to}
                              role="menuitem"
                              className="nav-dropdown-link"
                              onClick={() => setOpenNavMenu(null)}
                            >
                              {sub.label}
                            </Link>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}
            </nav>
          )}

          <div className="nav-actions">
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
                  title="ForRent AI Chat"
                  data-tour={TOUR_ANCHORS.NAV_AI_CHAT}
                >
                  <Lightbulb size={19} />
                </Link>

                <Link
                  to="/notifications"
                  className={`nav-icon-btn${isTabActive('/notifications') ? ' active' : ''}`}
                  aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
                  title="Notifications"
                  data-tour={TOUR_ANCHORS.NAV_NOTIFICATIONS}
                >
                  <Bell size={19} />
                  {unread > 0 && <span className="nav-bell-dot">{unread > 9 ? '9+' : unread}</span>}
                </Link>

                <Link
                  to="/settings"
                  className={`nav-icon-btn${isTabActive('/settings') ? ' active' : ''}`}
                  aria-label="Profile & Settings"
                  title="Profile & Settings"
                  data-tour={TOUR_ANCHORS.NAV_ACCOUNT}
                >
                  <Settings size={19} />
                </Link>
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

      {/* Mobile Slide-Over Navigation Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              className="nav-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              id="mobile-unified-menu"
              className="nav-drawer-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            >
              <div className="nav-drawer-head">
                {profile ? (
                  <Link
                    to="/settings"
                    className="nav-drawer-user"
                    onClick={() => setDrawerOpen(false)}
                  >
                    <span className="nav-drawer-avatar" aria-hidden="true">
                      {profile.avatar_url ? (
                        <img src={profile.avatar_url} alt="" />
                      ) : (
                        initials
                      )}
                    </span>
                    <span className="nav-drawer-user-meta">
                      <strong>{profile.full_name}</strong>
                      <span>{profile.email}</span>
                    </span>
                  </Link>
                ) : (
                  <Logo to="/" />
                )}

                <button
                  type="button"
                  className="nav-drawer-close"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="nav-drawer-scroll">
                {profile ? (
                  <>
                    <div className="nav-drawer-group">
                      <div className="nav-drawer-label">Menu</div>
                      <NavLink
                        to="/home"
                        end
                        className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <HomeIcon size={18} />
                        <span>Home</span>
                        <ChevronRight size={16} className="nav-drawer-chev" />
                      </NavLink>
                      <NavLink
                        to="/explore"
                        className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <Compass size={18} />
                        <span>Explore Homes</span>
                        <ChevronRight size={16} className="nav-drawer-chev" />
                      </NavLink>
                      {profile.role === 'landlord' ? (
                        <>
                          <NavLink
                            to="/landlord/properties"
                            className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                            onClick={() => setDrawerOpen(false)}
                          >
                            <Building2 size={18} />
                            <span>My Properties</span>
                            <ChevronRight size={16} className="nav-drawer-chev" />
                          </NavLink>
                          <NavLink
                            to="/landlord/properties/new"
                            className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                            onClick={() => setDrawerOpen(false)}
                          >
                            <PlusSquare size={18} />
                            <span>Add Property</span>
                            <ChevronRight size={16} className="nav-drawer-chev" />
                          </NavLink>
                        </>
                      ) : (
                        <NavLink
                          to="/saved"
                          className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                          onClick={() => setDrawerOpen(false)}
                        >
                          <Bookmark size={18} />
                          <span>Saved Properties</span>
                          <ChevronRight size={16} className="nav-drawer-chev" />
                        </NavLink>
                      )}
                      <NavLink
                        to="/ai-chat"
                        className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <Mic size={18} />
                        <span>ForRent AI Chat</span>
                        <ChevronRight size={16} className="nav-drawer-chev" />
                      </NavLink>
                      <NavLink
                        to="/notifications"
                        className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <Bell size={18} />
                        <span>Alerts</span>
                        {unread > 0 ? (
                          <span className="nav-drawer-badge">{unread > 99 ? '99+' : unread}</span>
                        ) : (
                          <ChevronRight size={16} className="nav-drawer-chev" />
                        )}
                      </NavLink>
                      <NavLink
                        to="/payments"
                        className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <Wallet size={18} />
                        <span>Payments</span>
                        <ChevronRight size={16} className="nav-drawer-chev" />
                      </NavLink>
                    </div>

                    <div className="nav-drawer-group">
                      <div className="nav-drawer-label">Account &amp; Support</div>
                      <NavLink
                        to="/regions"
                        className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <MapPin size={18} />
                        <span>Region</span>
                        <span className="nav-drawer-meta">{selectedRegion || 'All Ghana'}</span>
                      </NavLink>
                      <NavLink
                        to="/settings"
                        className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <Settings size={18} />
                        <span>Profile &amp; Settings</span>
                        <ChevronRight size={16} className="nav-drawer-chev" />
                      </NavLink>
                      <NavLink
                        to="/guide"
                        className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <HelpCircle size={18} />
                        <span>User &amp; Booking Guide</span>
                        <ChevronRight size={16} className="nav-drawer-chev" />
                      </NavLink>
                      <button
                        type="button"
                        className="nav-drawer-row"
                        onClick={() => {
                          setDrawerOpen(false)
                          startTour()
                        }}
                      >
                        <PlayCircle size={18} />
                        <span>Platform Tour</span>
                        <ChevronRight size={16} className="nav-drawer-chev" />
                      </button>
                      <NavLink
                        to="/contact"
                        className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                        onClick={() => setDrawerOpen(false)}
                      >
                        <MessageSquare size={18} />
                        <span>Contact Support</span>
                        <ChevronRight size={16} className="nav-drawer-chev" />
                      </NavLink>
                      {profile.role === 'admin' && isAdminConsoleAccessible() && (
                        <NavLink
                          to="/admin"
                          className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                          onClick={() => setDrawerOpen(false)}
                        >
                          <ShieldCheck size={18} />
                          <span>Admin Console</span>
                          <ChevronRight size={16} className="nav-drawer-chev" />
                        </NavLink>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="nav-drawer-group">
                    <div className="nav-drawer-label">Explore ForRent</div>
                    <NavLink
                      to="/"
                      end
                      className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                      onClick={() => setDrawerOpen(false)}
                    >
                      <HomeIcon size={18} />
                      <span>Welcome</span>
                      <ChevronRight size={16} className="nav-drawer-chev" />
                    </NavLink>
                    <NavLink
                      to="/guide"
                      className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                      onClick={() => setDrawerOpen(false)}
                    >
                      <HelpCircle size={18} />
                      <span>Booking Guide</span>
                      <ChevronRight size={16} className="nav-drawer-chev" />
                    </NavLink>
                    <NavLink
                      to="/about"
                      className={({ isActive }) => `nav-drawer-row${isActive ? ' active' : ''}`}
                      onClick={() => setDrawerOpen(false)}
                    >
                      <Building2 size={18} />
                      <span>About ForRent</span>
                      <ChevronRight size={16} className="nav-drawer-chev" />
                    </NavLink>
                  </div>
                )}

                <div className="nav-drawer-group">
                  <div className="nav-drawer-label">Preferences</div>
                  <div className="nav-drawer-prefs">
                    <AccessibilityBar />
                    <ThemeToggle />
                  </div>
                  <PWAInstallButton variant="mobile" />
                </div>
              </div>

              <div className="nav-drawer-foot">
                {profile ? (
                  <div className="nav-drawer-foot-btns">
                    {profile.role !== 'admin' && (
                      <Link
                        className="btn btn-gold"
                        to="/pay"
                        onClick={() => setDrawerOpen(false)}
                      >
                        <CreditCard size={16} />
                        <span>Access Pass</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={profile.role === 'admin' ? { gridColumn: '1 / -1' } : undefined}
                      onClick={() => {
                        setDrawerOpen(false)
                        signOut()
                      }}
                    >
                      <LogOut size={16} />
                      <span>Log out</span>
                    </button>
                  </div>
                ) : (
                  <div className="nav-drawer-foot-btns">
                    <Link
                      className="btn btn-ghost"
                      to="/login"
                      onClick={() => setDrawerOpen(false)}
                    >
                      Sign in
                    </Link>
                    <Link
                      className="btn btn-gold"
                      to="/signup"
                      onClick={() => setDrawerOpen(false)}
                    >
                      Get Started
                    </Link>
                  </div>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Formal docked mobile footer tab bar */}
      {profile && !drawerOpen && (
        <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
          <NavLink
            to="/home"
            end
            data-tour={TOUR_ANCHORS.MOBILE_NAV_HOME}
            className={`mbn-item${exploreActive ? ' active' : ''}`}
          >
            {exploreActive && <span className="mbn-active-bar" aria-hidden="true" />}
            <HomeIcon size={20} strokeWidth={exploreActive ? 2.2 : 1.75} />
            <span>Home</span>
          </NavLink>

          <NavLink
            to={savedDest}
            data-tour={TOUR_ANCHORS.MOBILE_NAV_SAVED}
            className={`mbn-item${savedActive ? ' active' : ''}`}
          >
            {savedActive && <span className="mbn-active-bar" aria-hidden="true" />}
            <Bookmark size={20} strokeWidth={savedActive ? 2.2 : 1.75} />
            <span>{savedLabel}</span>
          </NavLink>

          <NavLink
            to="/ai-chat"
            data-tour={TOUR_ANCHORS.MOBILE_NAV_AI_CHAT}
            className={`mbn-item${aiChatActive ? ' active' : ''}`}
            aria-label="Open ForRent AI Chat"
          >
            {aiChatActive && <span className="mbn-active-bar" aria-hidden="true" />}
            <Lightbulb size={20} strokeWidth={aiChatActive ? 2.2 : 1.75} />
            <span>AI Chat</span>
          </NavLink>

          <NavLink
            to="/notifications"
            data-tour={TOUR_ANCHORS.MOBILE_NAV_ALERTS}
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
            data-tour={TOUR_ANCHORS.MOBILE_NAV_PROFILE}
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

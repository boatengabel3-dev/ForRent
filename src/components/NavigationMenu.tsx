import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bell,
  Bookmark,
  Home as HomeIcon,
  Lightbulb,
  LogOut,
  Menu,
  Settings,
  User,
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
import { TourLauncher } from '../features/tour/TourLauncher'
import { TOUR_ANCHORS } from '../features/tour/anchors'
import type { Role } from '../lib/types'

interface FullscreenNavItem {
  to: string
  label: string
  end?: boolean
  badge?: number
}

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
  const notifs = useNotifications()
  const unread = (notifs.data ?? []).filter((n: any) => !n.is_read).length

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [focusedMobileIdx, setFocusedMobileIdx] = useState<number | null>(null)
  const [openNavMenu, setOpenNavMenu] = useState<string | null>(null)
  const [aiChatOpen, setAiChatOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  const navBarRef = useRef<HTMLElement>(null)
  const hoverCloseTimer = useRef<number | null>(null)
  const loc = useLocation()

  useEffect(() => {
    setDrawerOpen(false)
    setFocusedMobileIdx(null)
    setOpenNavMenu(null)
  }, [loc.pathname, loc.search])

  useEffect(() => {
    if (!drawerOpen) setFocusedMobileIdx(null)
  }, [drawerOpen])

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

  const mobileNavItems: FullscreenNavItem[] = profile
    ? [
        { to: '/home', label: 'Home', end: true },
        { to: '/explore', label: 'Explore' },
        ...(profile.role === 'landlord'
          ? [
              { to: '/landlord/properties', label: 'My Properties', end: true },
              { to: '/landlord/properties/new', label: 'Add Property' },
            ]
          : [{ to: '/saved', label: 'Saved' }]),
        { to: '/ai-chat', label: 'AI Chat' },
        { to: '/notifications', label: 'Alerts', badge: unread },
        { to: '/payments', label: 'Payments' },
        { to: '/settings', label: 'Profile' },
        ...(profile.role === 'admin' && isAdminConsoleAccessible()
          ? [{ to: '/admin', label: 'Admin Console' }]
          : []),
      ]
    : [
        { to: '/', label: 'Welcome', end: true },
        { to: '/guide', label: 'Booking Guide' },
        { to: '/about', label: 'About ForRent' },
      ]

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

      {/* Full-Screen Frosted Mobile Overlay Navigation */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            id="mobile-unified-menu"
            className="nav-fs-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setDrawerOpen(false)
            }}
          >
            <div className="nav-fs-top">
              <button
                type="button"
                className="nav-fs-close"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                autoFocus
              >
                <X size={24} strokeWidth={1.75} />
              </button>
              <span className="nav-fs-wordmark">ForRent</span>
            </div>

            <nav
              className="nav-fs-nav"
              aria-label="Primary destinations"
              onPointerLeave={() => setFocusedMobileIdx(null)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setFocusedMobileIdx(null)
                }
              }}
            >
              {mobileNavItems.map((item, idx) => {
                const active = isTabActive(item.to, item.end)
                const isFocused = focusedMobileIdx === idx
                const isDimmed = focusedMobileIdx !== null && focusedMobileIdx !== idx
                return (
                  <motion.div
                    key={item.to}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    transition={{
                      duration: 0.26,
                      delay: 0.04 + idx * 0.032,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                  >
                    <NavLink
                      to={item.to}
                      end={item.end}
                      className={`nav-fs-link${active ? ' is-active' : ''}${isFocused ? ' is-focused' : ''}${isDimmed ? ' is-dimmed' : ''}`}
                      onPointerEnter={() => setFocusedMobileIdx(idx)}
                      onTouchStart={() => setFocusedMobileIdx(idx)}
                      onFocus={() => setFocusedMobileIdx(idx)}
                      onClick={() => setDrawerOpen(false)}
                    >
                      <span>{item.label}</span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span className="nav-fs-count">{item.badge > 99 ? '99+' : item.badge}</span>
                      )}
                    </NavLink>
                  </motion.div>
                )
              })}
            </nav>

            <motion.footer
              className="nav-fs-footer"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="nav-fs-meta">
                {profile ? (
                  <>
                    <Link
                      to="/regions"
                      className="nav-fs-meta-link"
                      onClick={() => setDrawerOpen(false)}
                    >
                      {selectedRegion || 'All 16 Regions'}
                    </Link>
                    <Link
                      to="/guide"
                      className="nav-fs-meta-link"
                      onClick={() => setDrawerOpen(false)}
                    >
                      Booking Guide
                    </Link>
                    <Link
                      to="/contact"
                      className="nav-fs-meta-link"
                      onClick={() => setDrawerOpen(false)}
                    >
                      Contact
                    </Link>
                    <TourLauncher
                      variant="fs-link"
                      label="Guided Tour"
                      onLaunched={() => setDrawerOpen(false)}
                    />
                  </>
                ) : (
                  <>
                    <Link
                      to="/about"
                      className="nav-fs-meta-link"
                      onClick={() => setDrawerOpen(false)}
                    >
                      About
                    </Link>
                    <Link
                      to="/privacy"
                      className="nav-fs-meta-link"
                      onClick={() => setDrawerOpen(false)}
                    >
                      Privacy
                    </Link>
                    <Link
                      to="/terms"
                      className="nav-fs-meta-link"
                      onClick={() => setDrawerOpen(false)}
                    >
                      Terms
                    </Link>
                  </>
                )}
              </div>

              <div className="nav-fs-utility-row">
                <div className="nav-fs-account-actions">
                  {profile ? (
                    <>
                      {profile.role !== 'admin' && (
                        <Link
                          to="/pay"
                          className="nav-fs-accent-link"
                          onClick={() => setDrawerOpen(false)}
                        >
                          Access Pass
                        </Link>
                      )}
                      <button
                        type="button"
                        className="nav-fs-signout"
                        onClick={() => {
                          setDrawerOpen(false)
                          signOut()
                        }}
                      >
                        <LogOut size={15} aria-hidden="true" />
                        <span>Log out</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <Link
                        to="/login"
                        className="nav-fs-meta-link"
                        onClick={() => setDrawerOpen(false)}
                      >
                        Sign in
                      </Link>
                      <Link
                        to="/signup"
                        className="nav-fs-accent-link"
                        onClick={() => setDrawerOpen(false)}
                      >
                        Get started
                      </Link>
                    </>
                  )}
                </div>

                <div className="nav-fs-controls">
                  <AccessibilityBar compact />
                  <ThemeToggle compact />
                  <PWAInstallButton variant="topbar" />
                </div>
              </div>
            </motion.footer>
          </motion.div>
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

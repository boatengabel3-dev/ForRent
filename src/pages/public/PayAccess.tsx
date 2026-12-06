import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Lock,
  LogOut,
  MapPin,
  Receipt,
  RefreshCw,
  Smartphone,
  Wallet,
} from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useRegion } from '../../context/RegionContext'
import { errMsg, useEntitled, useSettings } from '../../lib/hooks'
import {
  initPaymentSession,
  openHostedPaystack,
  openPaystackInline,
  verifyPaystackReference,
  type InitializedPayment,
  type PaymentChannel,
} from '../../lib/payments'
import {
  FEATURED_CITIES,
  GHANA_REGIONS_INFO,
  TENANT_FEE_FALLBACK,
} from '../../lib/constants'
import { daysLeft, fmtDate, ghs } from '../../lib/format'
import { getCityImage } from '../../lib/media'
import { useToast } from '../../lib/toast'
import { Kente, Logo, PageSkeleton, Spinner } from '../../components/Common'
import { Tilt3DCard } from '../../components/Motion3D'
import { PWAInstallButton } from '../../components/PWAInstallButton'
import { ThemeToggle } from '../../components/ThemeToggle'
import {
  ChannelLogos,
  GyeNyameBackground,
  GyeNyameCrest,
  PaystackLogoMark,
} from '../../components/PaymentBrandMarks'

type MethodChoice = 'all' | 'mobile_money' | 'card'
type CheckoutStage =
  | 'choose_method'
  | 'summary'
  | 'initializing'
  | 'pending_checkout'
  | 'verifying'

const FLY_TRANSITION = { duration: 0.4, ease: [0.16, 1, 0.3, 1] as const }

const METHOD_OPTIONS: {
  id: MethodChoice
  label: string
  hint: string
  channels: PaymentChannel[]
  Icon: typeof Smartphone
}[] = [
  {
    id: 'all',
    label: 'All Channels',
    hint: 'MoMo or Card',
    channels: ['mobile_money', 'card'],
    Icon: Wallet,
  },
  {
    id: 'mobile_money',
    label: 'Mobile Money',
    hint: 'MTN · Telecel · AT',
    channels: ['mobile_money'],
    Icon: Smartphone,
  },
  {
    id: 'card',
    label: 'Bank Card',
    hint: 'Visa · Mastercard',
    channels: ['card'],
    Icon: CreditCard,
  },
]

export default function PayAccess() {
  const { profile, signOut } = useAuth()
  const { selectedRegion, selectRegion } = useRegion()
  const { entitled, loading, subscription } = useEntitled()
  const settings = useSettings()
  const qc = useQueryClient()
  const toast = useToast()
  const loc = useLocation() as { state?: { from?: string } }
  const nav = useNavigate()

  const [method, setMethod] = useState<MethodChoice>('all')
  const [stage, setStage] = useState<CheckoutStage>('choose_method')
  const [extending, setExtending] = useState(false)
  const [activeTx, setActiveTx] = useState<InitializedPayment | null>(null)
  const [selectedCity, setSelectedCity] = useState<string>('')
  const [regionsOpen, setRegionsOpen] = useState(false)
  const [error, setError] = useState('')

  const counts = useQuery({
    queryKey: ['loc-counts'],
    enabled: isConfigured,
    queryFn: async () =>
      ((await supabase.rpc('public_location_counts')).data ?? []) as {
        city: string
        count: number
      }[],
  })

  const pendingPay = useQuery({
    queryKey: ['pending-access-payment', profile?.id],
    enabled: isConfigured && Boolean(profile?.id) && !entitled,
    queryFn: async () => {
      const { data } = await supabase
        .from('payments')
        .select('reference, created_at')
        .eq('user_id', profile!.id)
        .eq('payment_type', 'tenant_subscription')
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      return data ?? null
    },
  })

  if (loading) return <PageSkeleton />

  const fee = Number(settings.data?.tenant_fee_pesewas ?? TENANT_FEE_FALLBACK)
  const days = Number(settings.data?.subscription_days ?? 30)
  const selectedMethod = METHOD_OPTIONS.find((m) => m.id === method) ?? METHOD_OPTIONS[0]
  const nextPath =
    loc.state?.from && loc.state.from.startsWith('/') && loc.state.from !== '/pay'
      ? loc.state.from
      : '/home'

  const baseDate =
    entitled && subscription?.expires_at ? new Date(subscription.expires_at) : new Date()
  const projectedExpiry = new Date(baseDate.getTime() + days * 86_400_000).toISOString()

  const inUnlockedView = entitled && !extending
  const activeStep = inUnlockedView
    ? 4
    : stage === 'initializing' || stage === 'pending_checkout' || stage === 'verifying'
      ? 3
      : stage === 'summary'
        ? 3
        : 2

  const stepperItems = [
    {
      step: 1,
      title: 'Account',
      sub: profile?.role === 'landlord' ? 'Landlord' : 'Verified',
    },
    {
      step: 2,
      title: 'Method',
      sub: activeStep > 2 ? selectedMethod.label : 'Choose',
    },
    {
      step: 3,
      title: 'Paystack',
      sub: inUnlockedView
        ? 'Paid'
        : stage === 'verifying'
          ? 'Verifying…'
          : stage === 'pending_checkout'
            ? 'Pending'
            : stage === 'summary'
              ? 'Summary'
              : ghs(fee),
    },
    {
      step: 4,
      title: 'Access',
      sub: inUnlockedView
        ? profile?.role === 'admin'
          ? 'Unlimited'
          : `${daysLeft(subscription?.expires_at)}d left`
        : `${days} days`,
    },
  ]

  const countFor = (c: string) =>
    counts.data?.find((x) => x.city.toLowerCase() === c.toLowerCase())?.count ?? 0

  const scrollToCheckout = () => {
    const el = document.getElementById('pay-checkout')
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleCitySelect = (city: string, region: string) => {
    selectRegion(region)
    setSelectedCity(city)
    if (inUnlockedView) {
      nav(`/explore?city=${encodeURIComponent(city)}`)
      return
    }
    toast(`${city} (${region}) selected — pay below to unlock listings.`)
    scrollToCheckout()
  }

  const handleRegionsAction = () => {
    if (inUnlockedView) {
      nav('/regions')
      return
    }
    setRegionsOpen((v) => !v)
  }

  const verifyAndUnlock = async (reference: string) => {
    setStage('verifying')
    setError('')
    try {
      const res = await verifyPaystackReference(reference)
      if (res.status === 'successful') {
        await qc.invalidateQueries({ queryKey: ['subscription'] })
        await qc.invalidateQueries({ queryKey: ['pending-access-payment'] })
        localStorage.removeItem('forrent_after_pay')
        setExtending(false)
        setStage('choose_method')
        toast('Payment confirmed. Welcome to ForRent.', 'ok')
        nav(selectedCity ? `/explore?city=${encodeURIComponent(selectedCity)}` : nextPath, {
          replace: true,
        })
        return true
      }
      if (res.result === 'pending') {
        setStage('pending_checkout')
        toast('Waiting for Paystack confirmation. Complete payment or verify again shortly.')
        return false
      }
      setStage('summary')
      setError('Payment was not completed. No charges were applied to your access pass.')
      return false
    } catch (e) {
      setStage('pending_checkout')
      setError(errMsg(e))
      return false
    }
  }

  const startPaystackPayment = async () => {
    setError('')
    setStage('initializing')
    try {
      if (selectedCity) {
        localStorage.setItem('forrent_after_pay', `/explore?city=${encodeURIComponent(selectedCity)}`)
      } else if (nextPath !== '/home') {
        localStorage.setItem('forrent_after_pay', nextPath)
      } else {
        localStorage.removeItem('forrent_after_pay')
      }

      const init = await initPaymentSession('tenant_subscription', {
        channels: selectedMethod.channels,
      })
      setActiveTx(init)

      if (init && typeof init.access_code === 'string' && init.access_code.trim()) {
        setStage('pending_checkout')
        openPaystackInline(init.access_code, {
          onSuccess: (ref) => {
            verifyAndUnlock(ref || init.reference)
          },
          onCancel: () => {
            setStage('pending_checkout')
            toast('Checkout closed. Reopen Paystack or verify if you already paid.')
          },
          onError: (msg) => {
            setStage('pending_checkout')
            const lower = String(msg ?? '').toLowerCase()
            if (
              init.authorization_url &&
              (lower.includes('access_code') || lower.includes('null') || lower.includes('undefined'))
            ) {
              openHostedPaystack(init.authorization_url)
              toast('Opened Paystack checkout page. Verify below once finished.')
              return
            }
            setError(msg)
          },
        })
        return
      }

      openHostedPaystack(init.authorization_url)
      setStage('pending_checkout')
    } catch (e) {
      const message = errMsg(e)
      setError(
        message.toLowerCase().includes('only tenants')
          ? 'Your initialize-payment Edge Function needs redeploying to allow landlord accounts to pay here, or sign in with a tenant account.'
          : message,
      )
      setStage('summary')
    }
  }

  const checkExistingAccess = async () => {
    setError('')
    const refToCheck = activeTx?.reference || pendingPay.data?.reference
    if (refToCheck) {
      await verifyAndUnlock(refToCheck)
      return
    }
    setStage('verifying')
    try {
      await qc.invalidateQueries({ queryKey: ['subscription'] })
      const fresh = await supabase
        .from('tenant_subscriptions')
        .select('id')
        .eq('tenant_id', profile!.id)
        .eq('status', 'active')
        .gt('expires_at', new Date().toISOString())
        .limit(1)
        .maybeSingle()
      if (fresh.data || profile?.role === 'admin') {
        toast('Access verified.', 'ok')
        nav(selectedCity ? `/explore?city=${encodeURIComponent(selectedCity)}` : nextPath, {
          replace: true,
        })
      } else {
        setStage('choose_method')
        toast('No active pass found yet. Complete Paystack checkout to unlock access.', 'bad')
      }
    } catch (e) {
      setStage('choose_method')
      setError(errMsg(e))
    }
  }

  const pct = Math.round(((activeStep - 1) / (stepperItems.length - 1)) * 100)

  return (
    <div className="pay-shell">
      <GyeNyameBackground />

      <div className="navbar-accent" aria-hidden />

      <header className="pay-topbar">
        <div className="container pay-topbar-inner">
          <Logo to="/" />
          <div className="pay-topbar-right">
            <ThemeToggle />
            <PWAInstallButton variant="nav" />
            {profile?.email && <span className="pay-user-email hide-m">{profile.email}</span>}
            <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>
              <LogOut size={15} />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="container pay-main">
        <div className="pay-hub-layout">
          {/* Left / Top: Explore by City Visual Showcase (with 0.4s Fly-In Animation) */}
          <section className="pay-cities-showcase" aria-labelledby="pay-explore-heading">
            <motion.header
              className="pay-cities-head"
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={FLY_TRANSITION}
            >
              <h1 id="pay-explore-heading">Explore by city</h1>
              <p className="muted" style={{ maxWidth: '50ch', margin: 0 }}>
                Browse reviewed neighbourhoods across Ghana or switch between all 16 regions.
              </p>

              <div className="pay-cities-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleRegionsAction}
                  aria-expanded={!inUnlockedView ? regionsOpen : undefined}
                >
                  <MapPin size={15} />
                  View all 16 regions
                </button>
                {!inUnlockedView && (
                  <button
                    type="button"
                    className="btn btn-gold btn-sm pay-jump-btn"
                    onClick={scrollToCheckout}
                  >
                    Unlock pass · {ghs(fee)}
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </motion.header>

            <AnimatePresence>
              {regionsOpen && !inUnlockedView && (
                <motion.div
                  className="pay-regions-drawer"
                  initial={{ opacity: 0, y: -14, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.98 }}
                  transition={FLY_TRANSITION}
                >
                  <div className="row between" style={{ marginBottom: '.6rem' }}>
                    <strong className="small">Choose a region to unlock</strong>
                    <span className="small muted">All 16 Ghana regions included</span>
                  </div>
                  <div className="pay-regions-pills">
                    {GHANA_REGIONS_INFO.map((r) => {
                      const active = selectedRegion === r.name
                      return (
                        <button
                          key={r.name}
                          type="button"
                          className={`pay-region-chip${active ? ' active' : ''}`}
                          onClick={() => {
                            selectRegion(r.name)
                            setSelectedCity('')
                            setRegionsOpen(false)
                            toast(`${r.name} selected — complete Paystack pass to view homes.`)
                            scrollToCheckout()
                          }}
                        >
                          {r.name}
                        </button>
                      )
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="pay-loc-grid">
              {FEATURED_CITIES.map((c, idx) => {
                const cnt = countFor(c.city)
                const isSelected =
                  selectedCity === c.city || (!selectedCity && selectedRegion === c.region)
                return (
                  <motion.div
                    key={c.city}
                    initial={{ opacity: 0, y: 30, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      ...FLY_TRANSITION,
                      delay: Math.min(idx * 0.04, 0.28),
                    }}
                    style={{ height: '100%' }}
                  >
                    <Tilt3DCard intensity={6} lift={-4}>
                      <button
                        type="button"
                        className={`loc-tile${isSelected ? ' is-selected' : ''}`}
                        style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                        onClick={() => handleCitySelect(c.city, c.region)}
                      >
                        <img
                          className="loc-tile-img"
                          src={getCityImage(c.city)}
                          alt={`${c.city} rental neighbourhood`}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                        <div className="loc-tile-scrim" />
                        {isSelected && (
                          <span className="pay-city-badge" aria-label="Selected city">
                            <Check size={12} strokeWidth={3} />
                          </span>
                        )}
                        <div className="loc-tile-body">
                          <strong>{c.city}</strong>
                          <span>
                            {isConfigured && cnt > 0
                              ? `${cnt} ${cnt === 1 ? 'listing' : 'listings'}`
                              : c.region}
                          </span>
                        </div>
                      </button>
                    </Tilt3DCard>
                  </motion.div>
                )
              })}
            </div>
          </section>

          {/* Right / Bottom: Paystack Access Pass Checkout */}
          <motion.aside
            id="pay-checkout"
            className="pay-main-single pay-checkout-col"
            aria-label="ForRent Access Pass Checkout"
            initial={{ opacity: 0, x: 26, y: 18 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ ...FLY_TRANSITION, delay: 0.06 }}
          >
            {/* Subscription & Checkout Progress Stepper */}
            <nav className="pay-stepper-wrap" aria-label="Subscription and payment progress">
              <div className="pay-stepper-track" aria-hidden="true">
                <div className="pay-stepper-fill" style={{ width: `${pct}%` }} />
              </div>
              <ol className="pay-stepper-list">
                {stepperItems.map((s) => {
                  const isDone = inUnlockedView ? s.step <= 4 : s.step < activeStep
                  const isCurrent = !inUnlockedView && s.step === activeStep
                  return (
                    <li
                      key={s.step}
                      className={`pay-stepper-item${isDone ? ' done' : ''}${isCurrent ? ' active' : ''}`}
                      aria-current={isCurrent ? 'step' : undefined}
                    >
                      <span className="pay-stepper-node" aria-hidden="true">
                        {isDone ? <Check size={13} strokeWidth={2.8} /> : s.step}
                      </span>
                      <div className="pay-stepper-copy">
                        <span className="pay-stepper-title">{s.title}</span>
                        <span className="pay-stepper-sub">{s.sub}</span>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </nav>

            {/* Focused 3D Checkout Experience */}
            <AnimatePresence mode="wait">
              {inUnlockedView ? (
                <motion.div
                  key="pay-unlocked"
                  initial={{ opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -14, scale: 0.98 }}
                  transition={FLY_TRANSITION}
                >
                  <div className="pay-branded-card">
                    <div className="pay-brand-banner">
                      <div className="pay-brand-banner-crest" aria-hidden="true">
                        <GyeNyameCrest size={78} interactive={false} tone="banner" />
                      </div>
                      <div className="pay-brand-banner-top">
                        <div className="pay-brand-mark-row">
                          <span className="pay-brand-emblem">
                            <img src="/logo-emblem.png" alt="ForRent" />
                          </span>
                          <div>
                            <div className="pay-brand-name">ForRent Access Pass</div>
                            <div className="pay-brand-sub">Active Membership · Gye Nyame Verified</div>
                          </div>
                        </div>
                        <span className="pay-brand-days">{daysLeft(subscription?.expires_at)}d left</span>
                      </div>
                      <Kente />
                    </div>

                    <div className="pay-brand-body stack">
                      <div className="pay-unlocked-row">
                        <CheckCircle2 size={22} color="var(--ok)" />
                        <div>
                          <strong>Full website access unlocked</strong>
                          <div className="small muted">
                            {profile?.role === 'admin'
                              ? 'Administrator unlimited access'
                              : `Valid until ${fmtDate(subscription?.expires_at)}`}
                          </div>
                        </div>
                      </div>

                      <div className="pay-receipt-table">
                        <div className="pay-summary-row">
                          <span className="muted">Member</span>
                          <strong className="pay-truncate">{profile?.full_name || profile?.email}</strong>
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Role</span>
                          <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>
                            {profile?.role}
                          </span>
                        </div>
                      </div>

                      <Link to={nextPath} className="btn btn-gold btn-block pay-primary-btn">
                        Enter ForRent Website
                        <ArrowRight size={17} />
                      </Link>

                      {profile?.role !== 'admin' && (
                        <motion.button
                          type="button"
                          className="btn btn-ghost btn-block pay-secondary-btn"
                          whileHover={{ y: -2, scale: 1.01 }}
                          whileTap={{ scale: 0.97, y: 1 }}
                          onClick={() => {
                            setExtending(true)
                            setStage('choose_method')
                            setError('')
                          }}
                        >
                          <CreditCard size={17} />
                          Extend pass ({ghs(fee)})
                        </motion.button>
                      )}
                    </div>
                  </div>
                </motion.div>
              ) : stage === 'choose_method' ? (
                <motion.div
                  key="pay-choose"
                  initial={{ opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -14, scale: 0.98 }}
                  transition={FLY_TRANSITION}
                >
                  <div className="pay-checkout-card">
                    <div className="stack">
                      <div className="pay-card-mini-brand">
                        <div className="pay-card-mini-brand-left">
                          <span className="pay-card-mini-logo">
                            <img src="/logo-emblem.png" alt="ForRent" />
                          </span>
                          <div>
                            <div className="pay-card-mini-title">ForRent Website Pass</div>
                            <div className="pay-card-mini-sub">
                              {selectedCity
                                ? `Unlock ${selectedCity} & all 16 regions`
                                : selectedRegion
                                  ? `Unlock ${selectedRegion} & all 16 regions`
                                  : 'Ghana Rentals · Protected Checkout'}
                            </div>
                          </div>
                        </div>
                        <GyeNyameCrest size={48} tone="gold" />
                      </div>

                      <div className="pay-card-head">
                        <div className="pay-price-fig">{ghs(fee)}</div>
                        <span className="pay-duration-tag">{days} days</span>
                      </div>

                      <div className="pay-method-group">
                        <span className="pay-section-label">Preferred Paystack channel</span>
                        <div className="pay-method-grid" role="radiogroup" aria-label="Payment method">
                          {METHOD_OPTIONS.map((opt) => {
                            const active = method === opt.id
                            return (
                              <motion.button
                                key={opt.id}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                className={`pay-method-btn${active ? ' active' : ''}`}
                                whileHover={{ y: -3, rotateX: 2.5, scale: 1.012 }}
                                whileTap={{ scale: 0.975, y: 1 }}
                                transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                                onClick={() => setMethod(opt.id)}
                              >
                                <div className="pay-method-left">
                                  <div className="pay-method-title-row">
                                    <opt.Icon size={16} aria-hidden="true" />
                                    <span className="pay-method-label">{opt.label}</span>
                                  </div>
                                  <span className="pay-method-hint">{opt.hint}</span>
                                </div>
                                <ChannelLogos channel={opt.id} />
                              </motion.button>
                            )
                          })}
                        </div>
                      </div>

                      <div className="pay-summary-lines">
                        <div className="pay-summary-row">
                          <span className="muted">Account</span>
                          <span className="pay-truncate">{profile?.email}</span>
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Duration</span>
                          <span>{days} days · No auto-debit</span>
                        </div>
                      </div>

                      <motion.button
                        type="button"
                        className="btn btn-gold btn-block pay-primary-btn"
                        whileHover={{ y: -3, scale: 1.014 }}
                        whileTap={{ scale: 0.97, y: 1.5 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                        onClick={() => {
                          setError('')
                          setStage('summary')
                        }}
                      >
                        <Receipt size={17} />
                        Review Payment Summary
                        <ArrowRight size={17} />
                      </motion.button>

                      {extending && (
                        <motion.button
                          type="button"
                          className="btn btn-ghost btn-block btn-sm pay-secondary-btn"
                          whileTap={{ scale: 0.975 }}
                          onClick={() => setExtending(false)}
                        >
                          Cancel extension
                        </motion.button>
                      )}

                      <motion.button
                        type="button"
                        className="btn btn-ghost btn-block pay-secondary-btn"
                        whileHover={{ y: -2, scale: 1.008 }}
                        whileTap={{ scale: 0.975, y: 1 }}
                        onClick={checkExistingAccess}
                      >
                        <RefreshCw size={15} />
                        {pendingPay.data ? 'Verify pending payment' : 'Already paid? Check access'}
                      </motion.button>

                      <div className="pay-trust-foot">
                        <PaystackLogoMark />
                        <span>Powered by Paystack · Encrypted GH₵ checkout</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="pay-summary"
                  initial={{ opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -14, scale: 0.98 }}
                  transition={FLY_TRANSITION}
                >
                  <div className="pay-branded-card" aria-label="ForRent official payment summary">
                    <div className="pay-brand-banner">
                      <div className="pay-brand-banner-crest" aria-hidden="true">
                        <GyeNyameCrest size={78} interactive={false} tone="banner" />
                      </div>
                      <div className="pay-brand-banner-top">
                        <div className="pay-brand-mark-row">
                          <span className="pay-brand-emblem">
                            <img src="/logo-emblem.png" alt="ForRent" />
                          </span>
                          <div>
                            <div className="pay-brand-name">ForRent Checkout Summary</div>
                            <div className="pay-brand-sub">
                              {extending ? 'Pass Extension · Ghana' : 'Full Website Access · Ghana'}
                            </div>
                          </div>
                        </div>
                        <span className="pay-brand-days">{days} days</span>
                      </div>
                      <Kente />
                    </div>

                    <div className="pay-brand-body stack">
                      <div className="pay-receipt-header">
                        <div>
                          <span className="small muted">Amount due today</span>
                          <div className="pay-price-fig">{ghs(fee)}</div>
                        </div>
                        <button
                          type="button"
                          className="pay-edit-link"
                          onClick={() => {
                            setStage('choose_method')
                            setError('')
                          }}
                          disabled={stage === 'initializing' || stage === 'verifying'}
                        >
                          <ArrowLeft size={14} />
                          Change method
                        </button>
                      </div>

                      <div className="pay-receipt-table">
                        <div className="pay-summary-row">
                          <span className="muted">Account holder</span>
                          <strong className="pay-truncate">
                            {profile?.full_name || profile?.email}
                          </strong>
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Receipt email</span>
                          <span className="pay-truncate">{profile?.email}</span>
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Payment method</span>
                          <ChannelLogos channel={method} />
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Access valid until</span>
                          <span className="pay-tabular">{fmtDate(projectedExpiry)}</span>
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Marketplace pass fee</span>
                          <span className="pay-tabular">{ghs(fee)}</span>
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Platform & setup fee</span>
                          <span className="pay-tabular">GH₵0.00</span>
                        </div>
                        <div className="pay-summary-row pay-summary-total">
                          <strong>Total payable</strong>
                          <strong className="pay-tabular">{ghs(fee)}</strong>
                        </div>
                      </div>

                      {error && (
                        <p className="alert bad" role="alert" style={{ margin: 0 }}>
                          {error}
                        </p>
                      )}

                      {stage === 'verifying' ? (
                        <div className="pay-verifying-box">
                          <Spinner />
                          <strong>Confirming with Paystack…</strong>
                          <p className="small muted" style={{ margin: 0 }}>
                            Verifying transaction and unlocking your account.
                          </p>
                        </div>
                      ) : (
                        <>
                          <motion.button
                            type="button"
                            className="btn btn-gold btn-block pay-primary-btn"
                            whileHover={{ y: -3, scale: 1.014 }}
                            whileTap={{ scale: 0.97, y: 1.5 }}
                            transition={{ type: 'spring', stiffness: 360, damping: 22 }}
                            onClick={startPaystackPayment}
                            disabled={stage === 'initializing' || !isConfigured}
                          >
                            <Lock size={17} />
                            {stage === 'initializing'
                              ? 'Launching Paystack…'
                              : `Confirm & Pay ${ghs(fee)} with Paystack`}
                          </motion.button>

                          {activeTx && stage === 'pending_checkout' && (
                            <div className="pay-pending-panel">
                              <div className="small">
                                <strong>Paystack reference</strong>{' '}
                                <span className="pay-tabular">{activeTx.reference}</span>
                              </div>
                              <div className="pay-pending-actions">
                                <a
                                  href={activeTx.authorization_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-ghost btn-sm"
                                >
                                  <ExternalLink size={14} />
                                  Open Paystack
                                </a>
                                <motion.button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  whileTap={{ scale: 0.96 }}
                                  onClick={() => verifyAndUnlock(activeTx.reference)}
                                >
                                  <RefreshCw size={14} />
                                  Verify payment
                                </motion.button>
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      <div className="pay-trust-foot">
                        <PaystackLogoMark />
                        <span>Powered by Paystack · Encrypted GH₵ checkout</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.aside>
        </div>
      </main>

      <footer className="pay-gate-footer">
        <Kente />
        <div className="container pay-gate-footer-inner small muted">
          <span>© {new Date().getFullYear()} ForRent Ghana.</span>
          <div className="row" style={{ gap: '1.25rem' }}>
            <Link to="/about">About</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/privacy">Privacy</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User,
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
import { daysLeft, fmtDate, ghs, normalizeGhPhone } from '../../lib/format'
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
  | 'confirmed'

type FieldState = 'idle' | 'valid' | 'invalid'

interface FieldFeedback {
  valid: boolean
  state: FieldState
  message: string
}

interface ConfirmedReceipt {
  reference: string
  amount: number
  methodLabel: string
  payerName: string
  email: string
  momoNumber?: string | null
  expiresAt: string
}

const FLY_TRANSITION = { duration: 0.4, ease: [0.16, 1, 0.3, 1] as const }

const SPARK_OFFSETS = [
  { x: 0, y: -44, color: '#E5BA58' },
  { x: 32, y: -32, color: '#38B376' },
  { x: 44, y: 0, color: '#E5BA58' },
  { x: 32, y: 32, color: '#38B376' },
  { x: 0, y: 44, color: '#E5BA58' },
  { x: -32, y: 32, color: '#38B376' },
  { x: -44, y: 0, color: '#E5BA58' },
  { x: -32, y: -32, color: '#38B376' },
]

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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function detectGhNetwork(normalized: string): string {
  const prefix = normalized.slice(4, 6)
  if (['24', '25', '53', '54', '55', '59'].includes(prefix)) return 'MTN MoMo'
  if (['20', '50'].includes(prefix)) return 'Telecel Cash'
  if (['26', '27', '56', '57'].includes(prefix)) return 'AT Money'
  return 'Ghana MoMo'
}

function validatePayerName(value: string, touched: boolean, isCard: boolean): FieldFeedback {
  const trimmed = value.trim()
  if (!trimmed) {
    return {
      valid: false,
      state: touched ? 'invalid' : 'idle',
      message: touched
        ? isCard
          ? 'Cardholder full name is required before continuing.'
          : 'Your full name is required for your Paystack receipt.'
        : isCard
          ? 'Required · Full name matching your Visa or Mastercard'
          : 'Required · Full name for your receipt',
    }
  }
  if (trimmed.length < 2) {
    return {
      valid: false,
      state: 'invalid',
      message: 'Enter at least 2 characters for your full name.',
    }
  }
  if (trimmed.length > 100) {
    return {
      valid: false,
      state: 'invalid',
      message: 'Full name must be under 100 characters.',
    }
  }
  return {
    valid: true,
    state: 'valid',
    message: isCard ? 'Cardholder name ready' : 'Receipt name looks good',
  }
}

function validateReceiptEmail(value: string, touched: boolean): FieldFeedback {
  const trimmed = value.trim()
  if (!trimmed) {
    return {
      valid: false,
      state: touched ? 'invalid' : 'idle',
      message: touched
        ? 'Receipt email is required so Paystack can send your confirmation.'
        : 'Required · Paystack confirmation & receipt email',
    }
  }
  if (!EMAIL_RE.test(trimmed)) {
    return {
      valid: false,
      state: 'invalid',
      message: 'Enter a valid email address (e.g. kwame@example.com).',
    }
  }
  return {
    valid: true,
    state: 'valid',
    message: 'Valid receipt email · Confirmation sent here',
  }
}

function validateMomoPhone(value: string, touched: boolean, required: boolean): FieldFeedback {
  const trimmed = value.trim()
  if (!trimmed) {
    if (!required) {
      return {
        valid: true,
        state: 'idle',
        message: 'Optional · Enter your MTN, Telecel, or AT MoMo number',
      }
    }
    return {
      valid: false,
      state: touched ? 'invalid' : 'idle',
      message: touched
        ? 'Enter a valid 10-digit Ghana MoMo number (e.g. 024 123 4567).'
        : 'Required · 10-digit Ghana MoMo number (MTN, Telecel, or AT)',
    }
  }

  const normalized = normalizeGhPhone(trimmed)
  if (normalized) {
    return {
      valid: true,
      state: 'valid',
      message: `Valid ${detectGhNetwork(normalized)} number (${normalized})`,
    }
  }

  const hasInvalidChars = /[^0-9+\s-]/.test(trimmed)
  const digitsOnly = trimmed.replace(/\D/g, '')
  if (!hasInvalidChars && !touched && digitsOnly.length > 0 && digitsOnly.length < 10) {
    const needed = trimmed.startsWith('+') || trimmed.startsWith('233') ? Math.max(1, 12 - digitsOnly.length) : 10 - digitsOnly.length
    return {
      valid: false,
      state: 'idle',
      message: `Keep typing · ${needed} more ${needed === 1 ? 'digit' : 'digits'} needed for a Ghana MoMo number`,
    }
  }

  return {
    valid: false,
    state: 'invalid',
    message: 'Use a valid Ghana MoMo prefix (024, 054, 055, 059, 020, 050, 027, 057) or +233…',
  }
}

function PaymentSuccessBadge() {
  return (
    <div className="pay-success-stage" aria-hidden="true">
      <motion.span
        className="pay-success-ring"
        initial={{ scale: 0.55, opacity: 0 }}
        animate={{ scale: [0.88, 1.12, 1], opacity: [0, 0.9, 0.55] }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      />
      {SPARK_OFFSETS.map((s, idx) => (
        <motion.span
          key={idx}
          className="pay-success-dot"
          style={{ background: s.color }}
          initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
          animate={{ x: s.x, y: s.y, scale: [0, 1.15, 0], opacity: [0, 1, 0] }}
          transition={{ duration: 0.72, delay: 0.08 + idx * 0.02, ease: [0.16, 1, 0.3, 1] }}
        />
      ))}
      <motion.div
        className="pay-success-badge"
        initial={{ scale: 0, rotate: -22 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 18 }}
      >
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none">
          <motion.path
            d="M5 12.5L9.5 17L19 7.5"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="30"
            initial={{ strokeDashoffset: 30, opacity: 0.3 }}
            animate={{ strokeDashoffset: 0, opacity: 1 }}
            transition={{ duration: 0.42, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
          />
        </svg>
      </motion.div>
    </div>
  )
}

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
  const [confirmedReceipt, setConfirmedReceipt] = useState<ConfirmedReceipt | null>(null)
  const [selectedCity, setSelectedCity] = useState<string>('')
  const [regionsOpen, setRegionsOpen] = useState(false)
  const [error, setError] = useState('')

  const [payerName, setPayerName] = useState('')
  const [receiptEmail, setReceiptEmail] = useState('')
  const [momoPhone, setMomoPhone] = useState('')
  const [touched, setTouched] = useState({ name: false, email: false, momo: false })
  const [submitAttempted, setSubmitAttempted] = useState(false)

  useEffect(() => {
    if (!profile) return
    setPayerName((prev) => (prev ? prev : profile.full_name || ''))
    setReceiptEmail((prev) => (prev ? prev : profile.email || ''))
    setMomoPhone((prev) => (prev ? prev : profile.phone || ''))
  }, [profile])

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

  const showMomoField = method === 'mobile_money' || method === 'all'
  const momoRequired = method === 'mobile_money'
  const nameCheck = validatePayerName(payerName, touched.name || submitAttempted, method === 'card')
  const emailCheck = validateReceiptEmail(receiptEmail, touched.email || submitAttempted)
  const momoCheck = showMomoField
    ? validateMomoPhone(momoPhone, touched.momo || submitAttempted, momoRequired)
    : { valid: true, state: 'idle' as FieldState, message: '' }

  const formReady = nameCheck.valid && emailCheck.valid && momoCheck.valid
  const missingCount = [nameCheck.valid, emailCheck.valid, momoCheck.valid].filter((v) => !v).length

  const inConfirmedView = stage === 'confirmed' && Boolean(confirmedReceipt)
  const inUnlockedView = !inConfirmedView && entitled && !extending
  const activeStep =
    inConfirmedView || inUnlockedView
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
      sub:
        inConfirmedView || inUnlockedView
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
      sub:
        inConfirmedView || inUnlockedView
          ? profile?.role === 'admin'
            ? 'Unlimited'
            : `${Math.max(days, daysLeft(subscription?.expires_at))}d left`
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
    if (inUnlockedView || inConfirmedView) {
      nav(`/explore?city=${encodeURIComponent(city)}`)
      return
    }
    toast(`${city} (${region}) selected — pay below to unlock listings.`)
    scrollToCheckout()
  }

  const handleRegionsAction = () => {
    if (inUnlockedView || inConfirmedView) {
      nav('/regions')
      return
    }
    setRegionsOpen((v) => !v)
  }

  const handleReviewSummary = () => {
    setSubmitAttempted(true)
    setTouched({ name: true, email: true, momo: true })
    setError('')
    if (!formReady) {
      toast('Please complete the highlighted payment fields before continuing.', 'bad')
      return
    }
    setStage('summary')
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
        setConfirmedReceipt({
          reference,
          amount: fee,
          methodLabel: selectedMethod.label,
          payerName: payerName.trim() || profile?.full_name || profile?.email || 'Member',
          email: receiptEmail.trim() || profile?.email || '',
          momoNumber: showMomoField ? normalizeGhPhone(momoPhone) : null,
          expiresAt: projectedExpiry,
        })
        setStage('confirmed')
        toast('Payment confirmed. Access unlocked.', 'ok')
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
    setSubmitAttempted(true)
    setTouched({ name: true, email: true, momo: true })
    if (!formReady) {
      setStage('choose_method')
      toast('Please fix the highlighted payment details before submitting.', 'bad')
      return
    }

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
        .select('id, expires_at')
        .eq('tenant_id', profile!.id)
        .eq('status', 'active')
        .gt('expires_at', new Date().toISOString())
        .limit(1)
        .maybeSingle()
      if (fresh.data || profile?.role === 'admin') {
        setConfirmedReceipt({
          reference: 'ACTIVE-PASS',
          amount: fee,
          methodLabel: selectedMethod.label,
          payerName: payerName.trim() || profile?.full_name || profile?.email || 'Member',
          email: receiptEmail.trim() || profile?.email || '',
          momoNumber: showMomoField ? normalizeGhPhone(momoPhone) : null,
          expiresAt: fresh.data?.expires_at || projectedExpiry,
        })
        setStage('confirmed')
        toast('Access verified.', 'ok')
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
  const enterDestination = selectedCity
    ? `/explore?city=${encodeURIComponent(selectedCity)}`
    : nextPath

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
                  aria-expanded={!inUnlockedView && !inConfirmedView ? regionsOpen : undefined}
                >
                  <MapPin size={15} />
                  View all 16 regions
                </button>
                {!inUnlockedView && !inConfirmedView && (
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
              {regionsOpen && !inUnlockedView && !inConfirmedView && (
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
                  const isDone =
                    inConfirmedView || inUnlockedView ? s.step <= 4 : s.step < activeStep
                  const isCurrent = !inConfirmedView && !inUnlockedView && s.step === activeStep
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
              {inConfirmedView && confirmedReceipt ? (
                <motion.div
                  key="pay-confirmed"
                  initial={{ opacity: 0, y: 24, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -14, scale: 0.98 }}
                  transition={FLY_TRANSITION}
                >
                  <div className="pay-branded-card" aria-live="polite">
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
                            <div className="pay-brand-name">Payment Confirmed</div>
                            <div className="pay-brand-sub">ForRent Access Pass Activated</div>
                          </div>
                        </div>
                        <span className="pay-brand-days">{days}d active</span>
                      </div>
                      <Kente />
                    </div>

                    <div className="pay-brand-body stack">
                      <div className="pay-success-hero">
                        <PaymentSuccessBadge />
                        <motion.h2
                          style={{ margin: '.2rem 0 0', fontSize: '1.45rem' }}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.34, delay: 0.14 }}
                        >
                          You&apos;re unlocked across Ghana
                        </motion.h2>
                        <motion.p
                          className="small muted"
                          style={{ margin: 0, maxWidth: '34ch' }}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.34, delay: 0.2 }}
                        >
                          Transaction verified with Paystack. Full rental details and landlord contacts are now open.
                        </motion.p>
                      </div>

                      <motion.div
                        className="pay-receipt-table"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.36, delay: 0.24 }}
                      >
                        <div className="pay-summary-row">
                          <span className="muted">Reference</span>
                          <strong className="pay-tabular">{confirmedReceipt.reference}</strong>
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Account holder</span>
                          <span className="pay-truncate">{confirmedReceipt.payerName}</span>
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Receipt email</span>
                          <span className="pay-truncate">{confirmedReceipt.email}</span>
                        </div>
                        {confirmedReceipt.momoNumber && (
                          <div className="pay-summary-row">
                            <span className="muted">MoMo number</span>
                            <span className="pay-tabular">{confirmedReceipt.momoNumber}</span>
                          </div>
                        )}
                        <div className="pay-summary-row">
                          <span className="muted">Channel</span>
                          <span>{confirmedReceipt.methodLabel}</span>
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Valid until</span>
                          <span className="pay-tabular">{fmtDate(confirmedReceipt.expiresAt)}</span>
                        </div>
                        <div className="pay-summary-row pay-summary-total">
                          <strong>Total paid</strong>
                          <strong className="pay-tabular">{ghs(confirmedReceipt.amount)}</strong>
                        </div>
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.36, delay: 0.32 }}
                      >
                        <Link
                          to={enterDestination}
                          className="btn btn-gold btn-block pay-primary-btn"
                        >
                          <ShieldCheck size={17} />
                          Enter ForRent Website
                          <ArrowRight size={17} />
                        </Link>
                      </motion.div>
                    </div>
                  </div>
                </motion.div>
              ) : inUnlockedView ? (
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
                      <motion.div
                        className="pay-unlocked-row"
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.35, delay: 0.08 }}
                      >
                        <motion.span
                          initial={{ scale: 0, rotate: -20 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ type: 'spring', stiffness: 320, damping: 18, delay: 0.12 }}
                          style={{ display: 'inline-flex' }}
                        >
                          <CheckCircle2 size={24} color="var(--ok)" />
                        </motion.span>
                        <div>
                          <strong>Full website access unlocked</strong>
                          <div className="small muted">
                            {profile?.role === 'admin'
                              ? 'Administrator unlimited access'
                              : `Valid until ${fmtDate(subscription?.expires_at)}`}
                          </div>
                        </div>
                      </motion.div>

                      <motion.div
                        className="pay-receipt-table"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.32, delay: 0.14 }}
                      >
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
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.32, delay: 0.2 }}
                      >
                        <Link to={nextPath} className="btn btn-gold btn-block pay-primary-btn">
                          Enter ForRent Website
                          <ArrowRight size={17} />
                        </Link>
                      </motion.div>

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

                      {/* Real-Time Validated Payment Form Fields */}
                      <div className="pay-form-fields">
                        <div className="pay-form-field">
                          <div className="pay-form-label-row">
                            <label htmlFor="pay-name" className="pay-form-label">
                              {method === 'card' ? 'Cardholder full name' : 'Full name'}
                            </label>
                            <span className="pay-req-tag">Required</span>
                          </div>
                          <div className="pay-input-wrap">
                            <User size={15} className="pay-input-icon" aria-hidden="true" />
                            <input
                              id="pay-name"
                              type="text"
                              autoComplete="name"
                              placeholder="e.g. Kwame Boateng"
                              className={`pay-input${nameCheck.state === 'valid' ? ' is-valid' : nameCheck.state === 'invalid' ? ' is-invalid' : ''}`}
                              value={payerName}
                              onChange={(e) => setPayerName(e.target.value)}
                              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                              aria-invalid={nameCheck.state === 'invalid'}
                              aria-describedby="pay-name-fb"
                            />
                            <span className="pay-input-status-icon" aria-hidden="true">
                              {nameCheck.state === 'valid' && <CheckCircle2 size={16} color="#279961" />}
                              {nameCheck.state === 'invalid' && <AlertCircle size={16} color="#D94E43" />}
                            </span>
                          </div>
                          <span
                            id="pay-name-fb"
                            className={`pay-field-feedback ${nameCheck.state === 'valid' ? 'ok' : nameCheck.state === 'invalid' ? 'bad' : 'hint'}`}
                          >
                            {nameCheck.message}
                          </span>
                        </div>

                        <div className="pay-form-field">
                          <div className="pay-form-label-row">
                            <label htmlFor="pay-email" className="pay-form-label">
                              Receipt email
                            </label>
                            <span className="pay-req-tag">Required</span>
                          </div>
                          <div className="pay-input-wrap">
                            <Mail size={15} className="pay-input-icon" aria-hidden="true" />
                            <input
                              id="pay-email"
                              type="email"
                              autoComplete="email"
                              placeholder="name@example.com"
                              className={`pay-input${emailCheck.state === 'valid' ? ' is-valid' : emailCheck.state === 'invalid' ? ' is-invalid' : ''}`}
                              value={receiptEmail}
                              onChange={(e) => setReceiptEmail(e.target.value)}
                              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                              aria-invalid={emailCheck.state === 'invalid'}
                              aria-describedby="pay-email-fb"
                            />
                            <span className="pay-input-status-icon" aria-hidden="true">
                              {emailCheck.state === 'valid' && <CheckCircle2 size={16} color="#279961" />}
                              {emailCheck.state === 'invalid' && <AlertCircle size={16} color="#D94E43" />}
                            </span>
                          </div>
                          <span
                            id="pay-email-fb"
                            className={`pay-field-feedback ${emailCheck.state === 'valid' ? 'ok' : emailCheck.state === 'invalid' ? 'bad' : 'hint'}`}
                          >
                            {emailCheck.message}
                          </span>
                        </div>

                        <AnimatePresence initial={false}>
                          {showMomoField && (
                            <motion.div
                              key="momo-field"
                              className="pay-form-field"
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                              style={{ overflow: 'hidden' }}
                            >
                              <div className="pay-form-label-row">
                                <label htmlFor="pay-momo" className="pay-form-label">
                                  Ghana Mobile Money number
                                </label>
                                <span className="pay-req-tag">
                                  {momoRequired ? 'Required' : 'Optional'}
                                </span>
                              </div>
                              <div className="pay-input-wrap">
                                <Phone size={15} className="pay-input-icon" aria-hidden="true" />
                                <input
                                  id="pay-momo"
                                  type="tel"
                                  inputMode="tel"
                                  autoComplete="tel"
                                  placeholder="024 123 4567"
                                  className={`pay-input${momoCheck.state === 'valid' ? ' is-valid' : momoCheck.state === 'invalid' ? ' is-invalid' : ''}`}
                                  value={momoPhone}
                                  onChange={(e) => setMomoPhone(e.target.value)}
                                  onBlur={() => setTouched((t) => ({ ...t, momo: true }))}
                                  aria-invalid={momoCheck.state === 'invalid'}
                                  aria-describedby="pay-momo-fb"
                                />
                                <span className="pay-input-status-icon" aria-hidden="true">
                                  {momoCheck.state === 'valid' && (
                                    <CheckCircle2 size={16} color="#279961" />
                                  )}
                                  {momoCheck.state === 'invalid' && (
                                    <AlertCircle size={16} color="#D94E43" />
                                  )}
                                </span>
                              </div>
                              <span
                                id="pay-momo-fb"
                                className={`pay-field-feedback ${momoCheck.state === 'valid' ? 'ok' : momoCheck.state === 'invalid' ? 'bad' : 'hint'}`}
                              >
                                {momoCheck.message}
                              </span>
                            </motion.div>
                          )}
                        </AnimatePresence>

                        <div className={`pay-readiness-row ${formReady ? 'ok' : 'pending'}`} aria-live="polite">
                          {formReady ? (
                            <>
                              <CheckCircle2 size={15} />
                              <span>All required payment fields verified — ready to review</span>
                            </>
                          ) : (
                            <>
                              <AlertCircle size={15} />
                              <span>
                                {missingCount} required {missingCount === 1 ? 'field' : 'fields'} needed before checkout
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="pay-summary-lines">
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
                        onClick={handleReviewSummary}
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
                          Edit details
                        </button>
                      </div>

                      <div className="pay-receipt-table">
                        <div className="pay-summary-row">
                          <span className="muted">Account holder</span>
                          <strong className="pay-truncate">
                            {payerName.trim() || profile?.full_name || profile?.email}
                          </strong>
                        </div>
                        <div className="pay-summary-row">
                          <span className="muted">Receipt email</span>
                          <span className="pay-truncate">{receiptEmail.trim() || profile?.email}</span>
                        </div>
                        {showMomoField && normalizeGhPhone(momoPhone) && (
                          <div className="pay-summary-row">
                            <span className="muted">MoMo number</span>
                            <span className="pay-tabular">{normalizeGhPhone(momoPhone)}</span>
                          </div>
                        )}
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

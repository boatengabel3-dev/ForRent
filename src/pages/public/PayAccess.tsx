import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Home,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { DEMO_PASS_KEY, errMsg, useEntitled, useSettings } from '../../lib/hooks'
import {
  initPaymentSession,
  openHostedPaystack,
  openPaystackInline,
  verifyPaystackReference,
  type InitializedPayment,
  type PaymentChannel,
} from '../../lib/payments'
import { TENANT_FEE_FALLBACK } from '../../lib/constants'
import { daysLeft, extractRentPeriod, fmtDate, ghs, normalizeGhPhone, rentPeriodUnit } from '../../lib/format'
import { findShowcaseProperty, getCityImage } from '../../lib/media'
import { useToast } from '../../lib/toast'
import { PageSkeleton, Spinner } from '../../components/Common'
import {
  MastercardBadge,
  MtnMomoBadge,
  PaystackLogoMark,
  TelecelBadge,
  VisaBadge,
} from '../../components/PaymentBrandMarks'
import type { PropertyCardData } from '../../lib/types'

type MethodChoice = 'mobile_money' | 'card'
type CheckoutStage =
  | 'review'
  | 'initializing'
  | 'pending_checkout'
  | 'verifying'
  | 'confirmed'

type IntentType = 'book' | 'contact' | 'location'

interface LocationState {
  from?: string
  intent?: IntentType
  property?: PropertyCardData & { advance_months?: number; agency_fee?: number }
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

const FLY_TRANSITION = { duration: 0.36, ease: [0.16, 1, 0.3, 1] as const }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function detectGhNetwork(normalized: string): string {
  const prefix = normalized.slice(4, 6)
  if (['24', '25', '53', '54', '55', '59'].includes(prefix)) return 'MTN MoMo'
  if (['20', '50'].includes(prefix)) return 'Telecel Cash'
  if (['26', '27', '56', '57'].includes(prefix)) return 'AT Money'
  return 'Ghana MoMo'
}

function validateMomoPhone(value: string, touched: boolean, required: boolean) {
  const trimmed = value.trim()
  if (!trimmed) {
    return {
      valid: !required,
      state: touched && required ? ('invalid' as const) : ('idle' as const),
      message: touched && required
        ? 'Enter your 10-digit Ghana MoMo number (e.g. 054 123 4567).'
        : 'MTN MoMo, Telecel Cash, or AT Money number',
    }
  }
  const normalized = normalizeGhPhone(trimmed)
  if (normalized) {
    return {
      valid: true,
      state: 'valid' as const,
      message: `${detectGhNetwork(normalized)} ready (${normalized})`,
    }
  }
  const hasInvalidChars = /[^0-9+\s-]/.test(trimmed)
  const digits = trimmed.replace(/\D/g, '')
  if (!hasInvalidChars && !touched && digits.length > 0 && digits.length < 10) {
    return {
      valid: false,
      state: 'idle' as const,
      message: `${10 - digits.length} more digits needed for Ghana MoMo`,
    }
  }
  return {
    valid: false,
    state: 'invalid' as const,
    message: 'Enter a valid Ghana MoMo number (024, 054, 055, 059, 020, 050, 027, 057)',
  }
}

const INTENT_COPY: Record<IntentType, { label: string; icon: typeof Calendar }> = {
  book: { label: 'Book a House Viewing', icon: Calendar },
  contact: { label: 'Talk with Landlord', icon: Phone },
  location: { label: 'Reveal Exact House Location', icon: MapPin },
}

export default function PayAccess() {
  const { profile, signOut } = useAuth()
  const { entitled, loading, subscription } = useEntitled()
  const settings = useSettings()
  const qc = useQueryClient()
  const toast = useToast()
  const nav = useNavigate()
  const loc = useLocation() as { state?: LocationState }
  const [sp] = useSearchParams()

  const propertyId = sp.get('property') || loc.state?.property?.id || ''
  const rawIntent = (sp.get('intent') || loc.state?.intent || 'book') as IntentType
  const intent: IntentType = ['book', 'contact', 'location'].includes(rawIntent) ? rawIntent : 'book'

  const [method, setMethod] = useState<MethodChoice>('mobile_money')
  const [stage, setStage] = useState<CheckoutStage>('review')
  const [extending, setExtending] = useState(false)
  const [activeTx, setActiveTx] = useState<InitializedPayment | null>(null)
  const [confirmedReceipt, setConfirmedReceipt] = useState<ConfirmedReceipt | null>(null)
  const [error, setError] = useState('')

  const [payerName, setPayerName] = useState('')
  const [receiptEmail, setReceiptEmail] = useState('')
  const [momoPhone, setMomoPhone] = useState('')
  const [touched, setTouched] = useState({ name: false, email: false, momo: false })
  const [submitAttempted, setSubmitAttempted] = useState(false)

  useEffect(() => {
    if (!profile) return
    setPayerName((prev) => prev || profile.full_name || '')
    setReceiptEmail((prev) => prev || profile.email || '')
    setMomoPhone((prev) => prev || profile.phone || '')
  }, [profile])

  const showcaseProp = propertyId ? findShowcaseProperty(propertyId) : null
  const propQuery = useQuery({
    queryKey: ['pay-property-context', propertyId],
    enabled: Boolean(propertyId) && !loc.state?.property && !showcaseProp && isConfigured,
    queryFn: async () => {
      const { data } = await supabase.rpc('get_property_detail', { p_id: propertyId })
      return (data ?? null) as any
    },
  })

  const selectedProperty: any = loc.state?.property || showcaseProp || propQuery.data || null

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
  const channels: PaymentChannel[] = method === 'mobile_money' ? ['mobile_money'] : ['card']
  const methodLabel = method === 'mobile_money' ? 'Mobile Money' : 'Bank Card'

  const returnPath = propertyId
    ? `/properties/${propertyId}?intent=${intent}`
    : loc.state?.from && loc.state.from.startsWith('/') && loc.state.from !== '/pay'
      ? loc.state.from
      : '/explore'

  const backPath = propertyId
    ? `/properties/${propertyId}`
    : loc.state?.from && loc.state.from.startsWith('/') && loc.state.from !== '/pay'
      ? loc.state.from
      : '/home'

  const baseDate =
    entitled && subscription?.expires_at ? new Date(subscription.expires_at) : new Date()
  const projectedExpiry = new Date(baseDate.getTime() + days * 86_400_000).toISOString()

  const nameValid = payerName.trim().length >= 2 && payerName.trim().length <= 100
  const emailValid = EMAIL_RE.test(receiptEmail.trim())
  const momoCheck = validateMomoPhone(
    momoPhone,
    touched.momo || submitAttempted,
    method === 'mobile_money',
  )
  const formReady = nameValid && emailValid && (method === 'card' || momoCheck.valid)

  const inConfirmedView = stage === 'confirmed' && Boolean(confirmedReceipt)
  const inUnlockedView = !inConfirmedView && entitled && !extending

  const initials = (profile?.full_name || profile?.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('')

  const intentMeta = INTENT_COPY[intent]
  const IntentIcon = intentMeta.icon

  const verifyAndUnlock = async (reference: string) => {
    setStage('verifying')
    setError('')
    try {
      const res = await verifyPaystackReference(reference)
      if (res.status === 'successful') {
        await qc.invalidateQueries({ queryKey: ['subscription'] })
        await qc.invalidateQueries({ queryKey: ['pending-access-payment'] })
        await qc.invalidateQueries({ queryKey: ['property'] })
        localStorage.removeItem('forrent_after_pay')
        setExtending(false)
        setConfirmedReceipt({
          reference,
          amount: fee,
          methodLabel,
          payerName: payerName.trim() || profile?.full_name || profile?.email || 'Member',
          email: receiptEmail.trim() || profile?.email || '',
          momoNumber: method === 'mobile_money' ? normalizeGhPhone(momoPhone) : null,
          expiresAt: projectedExpiry,
        })
        setStage('confirmed')
        toast('Payment verified. Access unlocked.', 'ok')
        return true
      }
      if (res.result === 'pending') {
        setStage('pending_checkout')
        toast('Waiting for Paystack confirmation. Complete checkout or tap Verify.', 'ok')
        return false
      }
      setStage('review')
      setError('Payment was not completed. No charges were applied.')
      return false
    } catch (e) {
      setStage('pending_checkout')
      setError(errMsg(e))
      return false
    }
  }

  const handlePayNow = async () => {
    setSubmitAttempted(true)
    setTouched({ name: true, email: true, momo: true })
    setError('')

    if (!formReady) {
      toast(
        method === 'mobile_money' && !momoCheck.valid
          ? momoCheck.message
          : 'Please check your full name and receipt email before paying.',
        'bad',
      )
      return
    }

    if (!isConfigured) {
      // Safe sandbox preview unlock when Supabase env is not connected
      try {
        window.localStorage.setItem(DEMO_PASS_KEY, '1')
      } catch {
        // ignore
      }
      await qc.invalidateQueries({ queryKey: ['subscription'] })
      setConfirmedReceipt({
        reference: `PREVIEW-${Date.now().toString().slice(-6)}`,
        amount: fee,
        methodLabel,
        payerName: payerName.trim() || profile?.full_name || 'Member',
        email: receiptEmail.trim() || profile?.email || '',
        momoNumber: method === 'mobile_money' ? normalizeGhPhone(momoPhone) : null,
        expiresAt: projectedExpiry,
      })
      setStage('confirmed')
      toast('Preview pass unlocked.', 'ok')
      return
    }

    setStage('initializing')
    try {
      localStorage.setItem('forrent_after_pay', returnPath)
      const init = await initPaymentSession('tenant_subscription', { channels })
      setActiveTx(init)

      if (init && typeof init.access_code === 'string' && init.access_code.trim()) {
        setStage('pending_checkout')
        openPaystackInline(init.access_code, {
          onSuccess: (ref) => {
            void verifyAndUnlock(ref || init.reference)
          },
          onCancel: () => {
            setStage('pending_checkout')
            toast('Checkout closed. Reopen Paystack or verify once finished.')
          },
          onError: (msg) => {
            setStage('pending_checkout')
            const lower = String(msg ?? '').toLowerCase()
            if (
              init.authorization_url &&
              (lower.includes('access_code') || lower.includes('null') || lower.includes('undefined'))
            ) {
              openHostedPaystack(init.authorization_url)
              toast('Opened Paystack checkout page. Verify once complete.')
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
      setStage('review')
    }
  }

  const checkExistingAccess = async () => {
    setError('')
    const refToCheck = activeTx?.reference || pendingPay.data?.reference
    if (refToCheck && isConfigured) {
      await verifyAndUnlock(refToCheck)
      return
    }
    if (!isConfigured) {
      toast('Connect Supabase & Paystack keys for live verification.', 'bad')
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
          methodLabel,
          payerName: payerName.trim() || profile?.full_name || profile?.email || 'Member',
          email: receiptEmail.trim() || profile?.email || '',
          momoNumber: method === 'mobile_money' ? normalizeGhPhone(momoPhone) : null,
          expiresAt: fresh.data?.expires_at || projectedExpiry,
        })
        setStage('confirmed')
        toast('Active access pass verified.', 'ok')
      } else {
        setStage('review')
        toast('No active pass found yet. Tap Pay Now to unlock.', 'bad')
      }
    } catch (e) {
      setStage('review')
      setError(errMsg(e))
    }
  }

  return (
    <div className="pay-rp-page">
      <div className="pay-rp-ambient" aria-hidden="true" />

      <div className="pay-rp-shell">
        {/* Top Floating Translucent Header */}
        <header className="pay-rp-topbar">
          <Link to={profile ? '/home' : '/'} className="pay-rp-brand" aria-label="ForRent Home">
            <span className="pay-rp-house-crest" aria-hidden="true">
              <Home size={20} strokeWidth={1.8} color="#E5BA58" />
              <span className="pay-rp-fr">FR</span>
            </span>
            <span className="pay-rp-wordmark">ForRent</span>
          </Link>

          <div className="pay-rp-user-right">
            <button
              type="button"
              className="pay-rp-signout"
              onClick={signOut}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={15} />
              <span className="hide-m">Sign out</span>
            </button>
            <Link to="/settings" className="pay-rp-avatar-wrap" aria-label="Profile settings">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.full_name || 'Account'} />
              ) : (
                <span className="pay-rp-avatar-initials">{initials || 'U'}</span>
              )}
              <span className="pay-rp-online-dot" aria-hidden="true" />
            </Link>
          </div>
        </header>

        {/* Back link & Hero Heading */}
        <div className="pay-rp-head">
          <button
            type="button"
            className="pay-rp-back"
            onClick={() => nav(backPath)}
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>
          <h1 className="pay-rp-title">Review &amp; Pay</h1>
          <p className="pay-rp-subtitle">Secure transaction with ForRent</p>
        </div>

        {/* Selected Property Context Pill (when unlocked from a house) */}
        {selectedProperty && (
          <motion.div
            className="pay-rp-prop-chip"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={FLY_TRANSITION}
          >
            <img
              src={
                selectedProperty.cover_url ||
                selectedProperty.images?.[0]?.image_url ||
                getCityImage(selectedProperty.city)
              }
              alt={selectedProperty.title}
              className="pay-rp-prop-thumb"
            />
            <div className="pay-rp-prop-meta">
              <span className="pay-rp-intent-tag">
                <IntentIcon size={12} />
                {intentMeta.label}
              </span>
              <strong>{selectedProperty.title}</strong>
              <span className="pay-rp-prop-sub">
                {[selectedProperty.neighbourhood, selectedProperty.city, selectedProperty.region]
                  .filter(Boolean)
                  .join(', ')}{' '}
                · {ghs(selectedProperty.monthly_rent)} /{' '}
                {rentPeriodUnit(extractRentPeriod(selectedProperty))}
              </span>
            </div>
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          {inConfirmedView && confirmedReceipt ? (
            <motion.section
              key="rp-confirmed"
              className="pay-rp-card pay-rp-confirmed-card"
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12 }}
              transition={FLY_TRANSITION}
              aria-live="polite"
            >
              <div className="pay-rp-confirmed-top">
                <span className="pay-rp-confirmed-icon">
                  <CheckCircle2 size={28} color="#34D399" />
                </span>
                <h2>Access Unlocked</h2>
                <p>
                  {selectedProperty
                    ? `You can now contact the landlord, inspect exact GPS directions, and book a viewing for "${selectedProperty.title}".`
                    : 'Your ForRent Access Pass is now active across all 16 regions.'}
                </p>
              </div>

              <div className="pay-rp-breakdown-rows">
                <div className="pay-rp-row">
                  <span>Reference</span>
                  <strong className="pay-tabular">{confirmedReceipt.reference}</strong>
                </div>
                <div className="pay-rp-row">
                  <span>Method</span>
                  <span>{confirmedReceipt.methodLabel}</span>
                </div>
                {confirmedReceipt.momoNumber && (
                  <div className="pay-rp-row">
                    <span>MoMo Number</span>
                    <span className="pay-tabular">{confirmedReceipt.momoNumber}</span>
                  </div>
                )}
                <div className="pay-rp-row">
                  <span>Valid Until</span>
                  <span className="pay-tabular">{fmtDate(confirmedReceipt.expiresAt)}</span>
                </div>
                <div className="pay-rp-divider" />
                <div className="pay-rp-total-row">
                  <strong>Total Paid</strong>
                  <span className="pay-rp-total-fig">{ghs(confirmedReceipt.amount)}</span>
                </div>
              </div>

              <Link to={returnPath} className="pay-rp-cta-btn">
                <ShieldCheck size={17} />
                <span>{selectedProperty ? 'Continue to Property' : 'Explore Homes'}</span>
                <ArrowRight size={17} />
              </Link>
            </motion.section>
          ) : inUnlockedView ? (
            <motion.section
              key="rp-unlocked"
              className="pay-rp-card pay-rp-confirmed-card"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={FLY_TRANSITION}
            >
              <div className="pay-rp-confirmed-top">
                <span className="pay-rp-confirmed-icon">
                  <CheckCircle2 size={28} color="#34D399" />
                </span>
                <h2>Your Access Pass is Active</h2>
                <p>
                  {profile?.role === 'admin'
                    ? 'Administrator access includes unlimited contact and location reveals.'
                    : `Valid until ${fmtDate(subscription?.expires_at)} (${daysLeft(subscription?.expires_at)} days left).`}
                </p>
              </div>

              <Link to={returnPath} className="pay-rp-cta-btn">
                <ShieldCheck size={17} />
                <span>{selectedProperty ? 'Continue to Property' : 'Explore Homes'}</span>
                <ArrowRight size={17} />
              </Link>

              {profile?.role !== 'admin' && (
                <button
                  type="button"
                  className="pay-rp-ghost-btn"
                  onClick={() => {
                    setExtending(true)
                    setStage('review')
                  }}
                >
                  Extend pass for another {days} days ({ghs(fee)})
                </button>
              )}
            </motion.section>
          ) : (
            <motion.div
              key="rp-checkout"
              className="pay-rp-stack"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={FLY_TRANSITION}
            >
              {/* Card 1: Access / Fee Breakdown */}
              <section className="pay-rp-card" aria-labelledby="rp-breakdown-title">
                <h2 id="rp-breakdown-title" className="pay-rp-card-heading">
                  Access Breakdown
                </h2>

                <div className="pay-rp-breakdown-rows">
                  <div className="pay-rp-row">
                    <span>Website Access Pass ({days} days)</span>
                    <strong className="pay-tabular">{ghs(fee)}</strong>
                  </div>
                  <div className="pay-rp-row">
                    <span>Landlord Phone &amp; Direct Chat</span>
                    <span className="pay-rp-included">Included</span>
                  </div>
                  <div className="pay-rp-row">
                    <span>Exact House Address &amp; Map Pin</span>
                    <span className="pay-rp-included">Included</span>
                  </div>
                  <div className="pay-rp-row">
                    <span>Platform Service Charge</span>
                    <span className="pay-tabular">GH₵0.00</span>
                  </div>
                </div>

                {selectedProperty && (
                  <p className="pay-rp-note">
                    Note: Listed rent ({ghs(selectedProperty.monthly_rent)} /{' '}
                    {rentPeriodUnit(extractRentPeriod(selectedProperty))}) is paid directly to the landlord only after you inspect the home in person.
                  </p>
                )}

                <div className="pay-rp-divider" />

                <div className="pay-rp-total-row">
                  <strong>Total Amount Due</strong>
                  <div className="pay-rp-total-right">
                    <span className="pay-rp-total-fig">{ghs(fee)}</span>
                    <span className="pay-rp-total-sub">For {days} Days</span>
                  </div>
                </div>
              </section>

              {/* Card 2: Payment Method */}
              <section className="pay-rp-card" aria-labelledby="rp-method-title">
                <h2 id="rp-method-title" className="pay-rp-card-heading">
                  Payment Method
                </h2>

                <div className="pay-rp-methods" role="radiogroup" aria-label="Payment method">
                  {/* Mobile Money Card */}
                  <div
                    role="radio"
                    aria-checked={method === 'mobile_money'}
                    tabIndex={0}
                    className={`pay-rp-method-option${method === 'mobile_money' ? ' active' : ''}`}
                    onClick={() => setMethod('mobile_money')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setMethod('mobile_money')
                      }
                    }}
                  >
                    <div className="pay-rp-method-top">
                      <span className="pay-rp-radio-left">
                        <span
                          className={`pay-rp-radio-dot${method === 'mobile_money' ? ' on' : ''}`}
                          aria-hidden="true"
                        />
                        <span className="pay-rp-method-name">Mobile Money</span>
                      </span>
                      <span className="pay-rp-badges">
                        <MtnMomoBadge />
                        <TelecelBadge />
                      </span>
                    </div>

                    <AnimatePresence initial={false}>
                      {method === 'mobile_money' && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.22 }}
                          style={{ overflow: 'hidden' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <label className="pay-rp-momo-pill" htmlFor="pay-rp-momo-input">
                            <span className="pay-rp-momo-prefix">Number:</span>
                            <input
                              id="pay-rp-momo-input"
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel"
                              placeholder="054 123 4567"
                              value={momoPhone}
                              onChange={(e) => setMomoPhone(e.target.value)}
                              onBlur={() => setTouched((t) => ({ ...t, momo: true }))}
                            />
                            {momoCheck.state === 'valid' && (
                              <CheckCircle2 size={15} color="#34D399" aria-hidden="true" />
                            )}
                            {momoCheck.state === 'invalid' && (
                              <AlertCircle size={15} color="#F87171" aria-hidden="true" />
                            )}
                          </label>
                          <span
                            className={`pay-rp-field-msg ${
                              momoCheck.state === 'valid'
                                ? 'ok'
                                : momoCheck.state === 'invalid'
                                  ? 'bad'
                                  : ''
                            }`}
                          >
                            {momoCheck.message}
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Bank Card Option */}
                  <div
                    role="radio"
                    aria-checked={method === 'card'}
                    tabIndex={0}
                    className={`pay-rp-method-option${method === 'card' ? ' active' : ''}`}
                    onClick={() => setMethod('card')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setMethod('card')
                      }
                    }}
                  >
                    <div className="pay-rp-method-top">
                      <span className="pay-rp-radio-left">
                        <span
                          className={`pay-rp-radio-dot${method === 'card' ? ' on' : ''}`}
                          aria-hidden="true"
                        />
                        <CreditCard size={17} color="#E5E7EB" aria-hidden="true" />
                        <span className="pay-rp-method-name">Card</span>
                      </span>
                      <span className="pay-rp-badges">
                        <VisaBadge />
                        <MastercardBadge />
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Receipt Details */}
                <div className="pay-rp-receipt-fields">
                  <label className="pay-rp-mini-input">
                    <User size={13} aria-hidden="true" />
                    <input
                      type="text"
                      placeholder="Full name"
                      aria-label="Full name for receipt"
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                    />
                  </label>
                  <label className="pay-rp-mini-input">
                    <Mail size={13} aria-hidden="true" />
                    <input
                      type="email"
                      placeholder="Receipt email"
                      aria-label="Receipt email"
                      value={receiptEmail}
                      onChange={(e) => setReceiptEmail(e.target.value)}
                      onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                    />
                  </label>
                </div>
              </section>

              {error && (
                <p className="alert bad" role="alert" style={{ margin: 0 }}>
                  {error}
                </p>
              )}

              {stage === 'verifying' ? (
                <div className="pay-rp-card pay-rp-verifying">
                  <Spinner />
                  <strong>Confirming transaction with Paystack…</strong>
                  <span className="small muted">Please wait a moment.</span>
                </div>
              ) : (
                <>
                  <motion.button
                    type="button"
                    data-tour="pay-primary-cta"
                    className="pay-rp-cta-btn"
                    whileHover={{ y: -2, scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={stage === 'initializing'}
                    onClick={() => void handlePayNow()}
                  >
                    <span>
                      {stage === 'initializing'
                        ? 'Opening Paystack…'
                        : `Pay Now · ${ghs(fee)}`}
                    </span>
                    <Lock size={16} />
                  </motion.button>

                  {activeTx && stage === 'pending_checkout' && (
                    <div className="pay-rp-pending">
                      <span className="small">
                        Ref: <strong className="pay-tabular">{activeTx.reference}</strong>
                      </span>
                      <div className="row" style={{ gap: '.5rem' }}>
                        <a
                          href={activeTx.authorization_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                        >
                          <ExternalLink size={13} /> Open Paystack
                        </a>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => void verifyAndUnlock(activeTx.reference)}
                        >
                          <RefreshCw size={13} /> Verify payment
                        </button>
                      </div>
                    </div>
                  )}

                  {isConfigured && (
                    <button
                      type="button"
                      className="pay-rp-check-link"
                      onClick={() => void checkExistingAccess()}
                    >
                      <RefreshCw size={13} />
                      {pendingPay.data ? 'Verify pending payment' : 'Already paid? Verify access'}
                    </button>
                  )}
                </>
              )}

              <div className="pay-rp-trust">
                <Lock size={12} aria-hidden="true" />
                <span>Encrypted by ForRent Secure Pay</span>
                <span aria-hidden="true">·</span>
                <PaystackLogoMark />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

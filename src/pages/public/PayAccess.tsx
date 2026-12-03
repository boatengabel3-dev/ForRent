import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Home as HomeIcon,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { errMsg, useEntitled, useSettings } from '../../lib/hooks'
import {
  initPaymentSession,
  openPaystackInline,
  verifyPaystackReference,
  type InitializedPayment,
  type PaymentChannel,
} from '../../lib/payments'
import { TENANT_FEE_FALLBACK } from '../../lib/constants'
import { daysLeft, fmtDate, ghs } from '../../lib/format'
import { MEDIA } from '../../lib/media'
import { useToast } from '../../lib/toast'
import { Kente, Logo, PageSkeleton, Spinner } from '../../components/Common'
import { PWAInstallButton } from '../../components/PWAInstallButton'

type MethodChoice = 'all' | 'mobile_money' | 'card'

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

const PASS_FEATURES = [
  {
    num: '01.',
    title: 'All 16 regions unlocked',
    desc: 'Browse apartments, single rooms, chamber & halls, and houses across Accra, Kumasi, Takoradi, and beyond.',
  },
  {
    num: '02.',
    title: 'Exact addresses & map pins',
    desc: 'Inspect street locations and interactive maps before arranging a physical viewing.',
  },
  {
    num: '03.',
    title: 'Direct landlord phone & WhatsApp',
    desc: 'Reach property owners and caretakers directly without middlemen or surprise viewing commissions.',
  },
  {
    num: '04.',
    title: 'Saved homes & listing access',
    desc: 'Save favourites, send enquiries, or publish rental properties for review.',
  },
] as const

export default function PayAccess() {
  const { profile, signOut } = useAuth()
  const { entitled, loading, subscription } = useEntitled()
  const settings = useSettings()
  const qc = useQueryClient()
  const toast = useToast()
  const loc = useLocation() as { state?: { from?: string } }
  const nav = useNavigate()

  const [method, setMethod] = useState<MethodChoice>('all')
  const [stage, setStage] = useState<'idle' | 'initializing' | 'pending_checkout' | 'verifying'>('idle')
  const [activeTx, setActiveTx] = useState<InitializedPayment | null>(null)
  const [error, setError] = useState('')
  const [imgErr, setImgErr] = useState(false)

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

  const verifyAndUnlock = async (reference: string) => {
    setStage('verifying')
    setError('')
    try {
      const res = await verifyPaystackReference(reference)
      if (res.status === 'successful') {
        await qc.invalidateQueries({ queryKey: ['subscription'] })
        await qc.invalidateQueries({ queryKey: ['pending-access-payment'] })
        localStorage.removeItem('forrent_after_pay')
        toast('Payment confirmed. Welcome to ForRent.', 'ok')
        nav(nextPath, { replace: true })
        return true
      }
      if (res.result === 'pending') {
        setStage('pending_checkout')
        toast('Waiting for Paystack confirmation. Complete payment or try verifying again shortly.')
        return false
      }
      setStage('idle')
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
      if (nextPath !== '/home') {
        localStorage.setItem('forrent_after_pay', nextPath)
      } else {
        localStorage.removeItem('forrent_after_pay')
      }

      const init = await initPaymentSession('tenant_subscription', {
        channels: selectedMethod.channels,
      })
      setActiveTx(init)

      if (init.access_code) {
        setStage('pending_checkout')
        openPaystackInline(init.access_code, {
          onSuccess: (ref) => {
            verifyAndUnlock(ref || init.reference)
          },
          onCancel: () => {
            setStage('pending_checkout')
            toast('Checkout closed. You can reopen Paystack or verify if you already paid.')
          },
          onError: (msg) => {
            setStage('pending_checkout')
            setError(msg)
          },
        })
        return
      }

      // Fallback when Edge Function does not include access_code (or older deployment)
      const inIframe = typeof window !== 'undefined' && window.self !== window.top
      if (inIframe) {
        window.open(init.authorization_url, '_blank', 'noopener,noreferrer')
        setStage('pending_checkout')
      } else {
        window.location.assign(init.authorization_url)
      }
    } catch (e) {
      const message = errMsg(e)
      setError(
        message.toLowerCase().includes('only tenants')
          ? 'Your initialize-payment Edge Function needs redeploying to allow landlord accounts to pay here, or sign in with a tenant account.'
          : message,
      )
      setStage('idle')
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
        nav(nextPath, { replace: true })
      } else {
        setStage('idle')
        toast('No active pass found yet. Complete Paystack checkout to unlock access.', 'bad')
      }
    } catch (e) {
      setStage('idle')
      setError(errMsg(e))
    }
  }

  return (
    <div className="pay-shell">
      <div className="navbar-accent" aria-hidden />

      <header className="pay-topbar">
        <div className="container pay-topbar-inner">
          <Logo to="/" />
          <div className="pay-topbar-right">
            <PWAInstallButton variant="nav" />
            {profile?.email && (
              <span className="pay-user-email hide-m">{profile.email}</span>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>
              <LogOut size={15} />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="container pay-main">
        <div className="pay-layout">
          {/* Left Column: Visual context + clear 01-04 breakdown */}
          <section className="pay-story">
            <div className="pay-hero-frame">
              {!imgErr ? (
                <img
                  src={MEDIA.heroResidence}
                  alt="Reviewed rental homes on ForRent across Ghana"
                  className="pay-hero-img"
                  referrerPolicy="no-referrer"
                  onError={() => setImgErr(true)}
                />
              ) : (
                <div className="prop-fallback adinkra">
                  <HomeIcon size={44} />
                </div>
              )}
              <div className="pay-hero-scrim" aria-hidden />
              <div className="pay-hero-caption">
                <span className="pay-hero-eyebrow">
                  {entitled ? 'Membership Active' : `${days}-Day Website Pass`}
                </span>
                <strong>{ghs(fee)} flat access fee · Zero hidden commissions</strong>
              </div>
            </div>

            <div className="pay-heading-block">
              <h1>
                {entitled
                  ? 'Your ForRent access is active.'
                  : 'Unlock every home and direct landlord contact.'}
              </h1>
              <p className="muted pay-lead">
                {entitled
                  ? `Active until ${fmtDate(subscription?.expires_at)} (${daysLeft(subscription?.expires_at)} days left). Step straight into the marketplace or extend your pass anytime.`
                  : `Pay ${ghs(fee)} once through Paystack for ${days} days of unrestricted access to listings, maps, and verified owners across Ghana.`}
              </p>
            </div>

            <ol className="pay-list">
              {PASS_FEATURES.map((item) => (
                <li key={item.num} className="pay-list-row">
                  <span className="pay-list-num">{item.num}</span>
                  <div>
                    <h3>{item.title}</h3>
                    <p className="muted">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Right Column: Interactive Paystack Checkout Card */}
          <aside className="pay-checkout-wrap">
            <div className="card pay-checkout-card">
              {entitled ? (
                <div className="stack">
                  <div className="pay-card-head">
                    <div>
                      <span className="small muted">Active Membership</span>
                      <div className="pay-status-title">
                        <CheckCircle2 size={22} color="var(--ok)" />
                        <span>Unlocked</span>
                      </div>
                    </div>
                    <div className="pay-price-fig">{daysLeft(subscription?.expires_at)}d left</div>
                  </div>

                  <div className="pay-summary-lines">
                    <div className="pay-summary-row">
                      <span className="muted">Account</span>
                      <strong>{profile?.full_name || profile?.email}</strong>
                    </div>
                    <div className="pay-summary-row">
                      <span className="muted">Valid until</span>
                      <strong>
                        {profile?.role === 'admin' ? 'Unlimited' : fmtDate(subscription?.expires_at)}
                      </strong>
                    </div>
                  </div>

                  <Link to={nextPath} className="btn btn-gold btn-block pay-primary-btn">
                    Enter ForRent Website
                    <ArrowRight size={17} />
                  </Link>

                  {profile?.role !== 'admin' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-block"
                      onClick={startPaystackPayment}
                      disabled={stage === 'initializing' || stage === 'verifying'}
                    >
                      <CreditCard size={17} />
                      {stage === 'initializing'
                        ? 'Starting Paystack…'
                        : `Extend another ${days} days (${ghs(fee)})`}
                    </button>
                  )}
                </div>
              ) : (
                <div className="stack">
                  <div className="pay-card-head">
                    <div>
                      <span className="small muted">ForRent Full Access · {days} Days</span>
                      <div className="pay-price-fig">{ghs(fee)}</div>
                    </div>
                  </div>

                  <div className="pay-method-group">
                    <span className="pay-section-label">Choose payment method</span>
                    <div className="pay-method-grid" role="radiogroup" aria-label="Payment method">
                      {METHOD_OPTIONS.map((opt) => {
                        const active = method === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            className={`pay-method-btn${active ? ' active' : ''}`}
                            onClick={() => setMethod(opt.id)}
                            disabled={stage === 'initializing' || stage === 'verifying'}
                          >
                            <opt.Icon size={17} />
                            <span className="pay-method-label">{opt.label}</span>
                            <span className="pay-method-hint">{opt.hint}</span>
                          </button>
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
                      <span className="muted">Access window</span>
                      <span>{days} days · One-time fee</span>
                    </div>
                    <div className="pay-summary-row pay-summary-total">
                      <strong>Total due</strong>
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
                      <button
                        type="button"
                        className="btn btn-gold btn-block pay-primary-btn"
                        onClick={startPaystackPayment}
                        disabled={stage === 'initializing' || !isConfigured}
                      >
                        <Lock size={17} />
                        {stage === 'initializing'
                          ? 'Connecting to Paystack…'
                          : `Pay ${ghs(fee)} with Paystack`}
                      </button>

                      {activeTx && stage === 'pending_checkout' && (
                        <div className="pay-pending-panel">
                          <div className="small">
                            <strong>Checkout ready</strong> · Ref{' '}
                            <span className="pay-tabular">{activeTx.reference.slice(-10)}</span>
                          </div>
                          <div className="pay-pending-actions">
                            <a
                              href={activeTx.authorization_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-ghost btn-sm"
                            >
                              <ExternalLink size={14} />
                              Open Paystack page
                            </a>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => verifyAndUnlock(activeTx.reference)}
                            >
                              <RefreshCw size={14} />
                              Verify payment
                            </button>
                          </div>
                        </div>
                      )}

                      {stage !== 'pending_checkout' && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-block btn-sm"
                          onClick={checkExistingAccess}
                        >
                          <RefreshCw size={15} />
                          {pendingPay.data
                            ? 'Verify recent pending payment'
                            : 'Already paid? Check access'}
                        </button>
                      )}
                    </>
                  )}

                  <div className="pay-trust-foot">
                    <ShieldCheck size={15} color="var(--forest)" />
                    <span>Secured by Paystack · Mobile Money, Visa & Mastercard</span>
                  </div>
                </div>
              )}
            </div>
          </aside>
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

import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, Clock, RefreshCw, ShieldCheck, XCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { verifyPaystackReference } from '../../lib/payments'
import { Logo, Spinner } from '../../components/Common'

type R = { result: string; status?: string; payment_type?: string; property_id?: string }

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

function AnimatedSuccessEmblem() {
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

/** Paystack redirects here. We never trust the URL: the server re-verifies the reference with Paystack. */
export default function PaymentCallback() {
  const [sp] = useSearchParams()
  const ref = sp.get('reference') ?? sp.get('trxref')
  const { session, loading } = useAuth()
  const qc = useQueryClient()
  const [r, setR] = useState<R | null>(null)
  const [err, setErr] = useState('')
  const tries = useRef(0)

  useEffect(() => {
    if (loading || !ref) return
    if (!session) return
    let stop = false
    const run = async () => {
      try {
        const data = await verifyPaystackReference(ref)
        if (stop) return
        setR(data as R)
        if ((data as R).result === 'pending' && tries.current++ < 6) {
          setTimeout(run, 4000)
        } else {
          qc.invalidateQueries()
        }
      } catch {
        if (stop) return
        setErr(
          'We could not confirm this payment yet. It will update automatically once Paystack confirms it; check Payment History shortly.',
        )
      }
    }
    run()
    return () => {
      stop = true
    }
  }, [loading, session, ref, qc])

  const ok = r?.status === 'successful'
  const failed = r && ['failed', 'abandoned'].includes(r.status ?? '')
  const savedDest = typeof window !== 'undefined' ? localStorage.getItem('forrent_after_pay') : null
  const hasPropertyReturn = Boolean(savedDest && savedDest.startsWith('/properties/'))
  const home =
    r?.payment_type === 'property_listing'
      ? '/landlord/properties'
      : savedDest && savedDest.startsWith('/')
        ? savedDest
        : '/home'

  const clearSaved = () => {
    try {
      localStorage.removeItem('forrent_after_pay')
    } catch {
      // ignore
    }
  }

  const stateKey = !ref
    ? 'no-ref'
    : !session && !loading
      ? 'login'
      : err
        ? 'error'
        : !r || r.result === 'pending'
          ? 'pending'
          : ok
            ? 'success'
            : failed
              ? 'failed'
              : 'checking'

  return (
    <div className="container section" style={{ maxWidth: 560 }}>
      <Logo to="/" />
      <motion.div
        className="card center stack"
        style={{ marginTop: '1.5rem', overflow: 'hidden', padding: 0 }}
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      >
        <div style={{ paddingTop: '.85rem' }}>
          <span className="oval-divider" aria-hidden="true" />
        </div>
        <div style={{ padding: '1.25rem 1.5rem 1.75rem' }}>
          <AnimatePresence mode="wait">
            {stateKey === 'no-ref' && (
              <motion.div
                key="no-ref"
                className="stack"
                style={{ justifyItems: 'center' }}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <XCircle size={44} color="#B3392F" />
                <h2 style={{ margin: 0 }}>No payment reference</h2>
                <Link className="btn btn-primary" to="/">
                  Home
                </Link>
              </motion.div>
            )}

            {stateKey === 'login' && (
              <motion.div
                key="login"
                className="stack"
                style={{ justifyItems: 'center' }}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <h2 style={{ margin: 0 }}>Please log in</h2>
                <Link className="btn btn-primary" to="/login">
                  Log in
                </Link>
              </motion.div>
            )}

            {stateKey === 'error' && (
              <motion.div
                key="error"
                className="stack"
                style={{ justifyItems: 'center' }}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <Clock size={44} color="#B7791F" />
                <h2 style={{ margin: 0 }}>Confirming…</h2>
                <p style={{ margin: 0 }}>{err}</p>
                <Link className="btn btn-primary" to="/pay">
                  Back to Access Pass
                </Link>
              </motion.div>
            )}

            {stateKey === 'pending' && (
              <motion.div
                key="pending"
                className="stack"
                style={{ justifyItems: 'center' }}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <Spinner />
                <h2 style={{ margin: 0 }}>Confirming your payment</h2>
                <p className="muted" style={{ margin: 0 }}>
                  This usually takes a few seconds. Please do not close this page.
                </p>
              </motion.div>
            )}

            {stateKey === 'success' && (
              <motion.div
                key="success"
                className="pay-success-hero"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
              >
                <AnimatedSuccessEmblem />

                <motion.h2
                  style={{ margin: '.25rem 0 0' }}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.14 }}
                >
                  Payment confirmed
                </motion.h2>

                <motion.p
                  className="muted"
                  style={{ margin: 0, maxWidth: '38ch' }}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.2 }}
                >
                  {r?.payment_type === 'property_listing'
                    ? 'Your property listing fee is settled and queued for administrator approval.'
                    : 'Your ForRent website access pass is now active across all 16 regions.'}
                </motion.p>

                <motion.div
                  className="pay-success-ref-box"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.34, delay: 0.26 }}
                >
                  <div className="pay-summary-row">
                    <span className="muted">Status</span>
                    <span className="pay-field-feedback ok">
                      <CheckCircle2 size={14} />
                      Confirmed by Paystack
                    </span>
                  </div>
                  <div className="pay-summary-row">
                    <span className="muted">Reference</span>
                    <strong className="pay-tabular">{ref}</strong>
                  </div>
                </motion.div>

                <motion.div
                  style={{ width: '100%', marginTop: '.35rem' }}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.34, delay: 0.32 }}
                >
                  <Link className="btn btn-gold btn-block" to={home} onClick={clearSaved}>
                    <ShieldCheck size={17} />
                    {r?.payment_type === 'property_listing'
                      ? 'View my properties'
                      : hasPropertyReturn
                        ? 'Continue to Property'
                        : 'Enter ForRent Website'}
                    <ArrowRight size={17} />
                  </Link>
                </motion.div>
              </motion.div>
            )}

            {stateKey === 'failed' && (
              <motion.div
                key="failed"
                className="stack"
                style={{ justifyItems: 'center' }}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <XCircle size={44} color="#B3392F" />
                <h2 style={{ margin: 0 }}>Payment not completed</h2>
                <p style={{ margin: 0 }}>You were not charged for any service. You can try again.</p>
                <Link
                  className="btn btn-primary"
                  to={r?.payment_type === 'property_listing' ? '/landlord/properties' : '/pay'}
                >
                  <RefreshCw size={15} />
                  Try again
                </Link>
              </motion.div>
            )}

            {stateKey === 'checking' && (
              <motion.div
                key="checking"
                className="stack"
                style={{ justifyItems: 'center' }}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >
                <Clock size={44} color="#B7791F" />
                <h2 style={{ margin: 0 }}>We are checking this payment</h2>
                <p style={{ margin: 0 }}>
                  Reference {ref}. If money left your account, contact support with this reference.
                </p>
                <Link className="btn btn-primary" to="/pay">
                  Back to Access Pass
                </Link>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  )
}

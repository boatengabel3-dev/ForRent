import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, XCircle, Clock } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../context/AuthContext'
import { verifyPaystackReference } from '../../lib/payments'
import { Logo, Spinner } from '../../components/Common'

type R = { result: string; status?: string; payment_type?: string; property_id?: string }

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

  return (
    <div className="container section" style={{ maxWidth: 560 }}>
      <Logo to="/" />
      <div className="card center stack" style={{ marginTop: '1.5rem' }}>
        {!ref ? (
          <>
            <XCircle size={44} color="#B3392F" />
            <h2>No payment reference</h2>
            <Link className="btn btn-primary" to="/">
              Home
            </Link>
          </>
        ) : !session && !loading ? (
          <>
            <h2>Please log in</h2>
            <Link className="btn btn-primary" to="/login">
              Log in
            </Link>
          </>
        ) : err ? (
          <>
            <Clock size={44} color="#B7791F" />
            <h2>Confirming…</h2>
            <p>{err}</p>
            <Link className="btn btn-primary" to="/pay">
              Back to Access Pass
            </Link>
          </>
        ) : !r || r.result === 'pending' ? (
          <>
            <Spinner />
            <h2>Confirming your payment</h2>
            <p className="muted">This usually takes a few seconds. Please do not close this page.</p>
          </>
        ) : ok ? (
          <>
            <CheckCircle2 size={44} color="#1F7A4D" />
            <h2>Payment confirmed</h2>
            <p>
              {r.payment_type === 'property_listing'
                ? 'Your property is now waiting for administrator approval.'
                : 'Your ForRent website access is now active.'}
            </p>
            <Link className="btn btn-gold" to={home} onClick={clearSaved}>
              {r.payment_type === 'property_listing' ? 'View my properties' : 'Enter ForRent Website'}
            </Link>
          </>
        ) : failed ? (
          <>
            <XCircle size={44} color="#B3392F" />
            <h2>Payment not completed</h2>
            <p>You were not charged for any service. You can try again.</p>
            <Link
              className="btn btn-primary"
              to={r.payment_type === 'property_listing' ? '/landlord/properties' : '/pay'}
            >
              Try again
            </Link>
          </>
        ) : (
          <>
            <Clock size={44} color="#B7791F" />
            <h2>We are checking this payment</h2>
            <p>Reference {ref}. If money left your account, contact support with this reference.</p>
            <Link className="btn btn-primary" to="/pay">
              Back to Access Pass
            </Link>
          </>
        )}
      </div>
    </div>
  )
}

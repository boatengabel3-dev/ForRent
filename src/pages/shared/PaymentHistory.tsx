import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, CheckCircle2, Copy, CreditCard, RefreshCw, ShieldCheck, Wallet } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { Badge, Empty, Kpi, TableSkeleton } from '../../components/Common'
import { daysLeft, fmtDate, fmtDateTime, ghs } from '../../lib/format'
import { statusTone } from '../../lib/constants'
import { verifyPaystackReference } from '../../lib/payments'
import { errMsg, useEntitled } from '../../lib/hooks'
import { useToast } from '../../lib/toast'
import type { Payment } from '../../lib/types'

export default function PaymentHistory() {
  const { profile } = useAuth()
  const { entitled, subscription } = useEntitled()
  const qc = useQueryClient()
  const toast = useToast()
  const [filter, setFilter] = useState<'all' | 'successful' | 'pending'>('all')
  const [checkingRef, setCheckingRef] = useState<string | null>(null)
  const [copiedRef, setCopiedRef] = useState<string | null>(null)

  const q = useQuery({
    queryKey: ['my-payments', profile?.id],
    queryFn: async () =>
      ((await supabase.from('payments').select('*').order('created_at', { ascending: false })).data ??
        []) as Payment[],
  })

  const recheck = async (reference: string) => {
    setCheckingRef(reference)
    try {
      const data = await verifyPaystackReference(reference)
      toast(
        data?.status === 'successful' ? 'Payment confirmed.' : `Status: ${data?.status ?? 'pending'}`,
        data?.status === 'successful' ? 'ok' : ''
      )
      qc.invalidateQueries()
    } catch (e) {
      toast(errMsg(e), 'bad')
    } finally {
      setCheckingRef(null)
    }
  }

  const copyRef = async (ref: string) => {
    try {
      await navigator.clipboard.writeText(ref)
      setCopiedRef(ref)
      toast('Reference copied.', 'ok')
      setTimeout(() => setCopiedRef(null), 1800)
    } catch {
      toast(ref)
    }
  }

  if (q.isLoading) return <TableSkeleton rows={5} cols={5} />

  const rows = q.data ?? []
  const settledRows = rows.filter((p) => p.status === 'successful')
  const pendingRows = rows.filter((p) => p.status === 'pending')
  const totalSettled = settledRows.reduce((sum, p) => sum + Number(p.amount || 0), 0)

  const filtered =
    filter === 'successful' ? settledRows : filter === 'pending' ? pendingRows : rows

  return (
    <div className="stack">
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <Kpi
          icon={<ShieldCheck size={16} />}
          label="Access Pass Status"
          value={
            profile?.role === 'admin'
              ? 'Administrator'
              : entitled && subscription
                ? `Active · ${daysLeft(subscription.expires_at)}d left`
                : 'Not active'
          }
        />
        <Kpi
          icon={<CheckCircle2 size={16} />}
          label="Successful Payments"
          value={<span className="pay-tabular">{settledRows.length}</span>}
        />
        <Kpi
          icon={<Wallet size={16} />}
          label="Total Settled"
          value={<span className="pay-tabular">{ghs(totalSettled)}</span>}
        />
      </div>

      <div className="card flat row between" style={{ gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <strong>
            {profile?.role === 'admin'
              ? 'Unlimited Administrator Access'
              : entitled && subscription
                ? `Website access active until ${fmtDate(subscription.expires_at)}`
                : 'Unlock full property search and landlord contact details'}
          </strong>
          <p className="small muted" style={{ margin: '.15rem 0 0' }}>
            {profile?.role === 'admin'
              ? 'Admin accounts have unrestricted platform access.'
              : 'All platform transactions run securely through Paystack (MoMo & cards).'}
          </p>
        </div>
        {profile?.role !== 'admin' && (
          <Link to="/pay" className="btn btn-gold btn-sm">
            <CreditCard size={15} />
            {entitled ? 'Extend Access Pass' : 'Pay for Access Pass'}
          </Link>
        )}
      </div>

      {!rows.length ? (
        <Empty title="No payments yet">
          <p>Your Paystack payments and verification receipts will appear here.</p>
          {profile?.role !== 'admin' && (
            <Link to="/pay" className="btn btn-primary btn-sm">
              View Access Pass
            </Link>
          )}
        </Empty>
      ) : (
        <>
          <div className="row between" style={{ flexWrap: 'wrap', gap: '.75rem' }}>
            <div className="segmented-tabs" role="group" aria-label="Filter payments">
              <button
                type="button"
                className={`seg-tab${filter === 'all' ? ' active' : ''}`}
                onClick={() => setFilter('all')}
              >
                All ({rows.length})
              </button>
              <button
                type="button"
                className={`seg-tab${filter === 'successful' ? ' active' : ''}`}
                onClick={() => setFilter('successful')}
              >
                Successful ({settledRows.length})
              </button>
              <button
                type="button"
                className={`seg-tab${filter === 'pending' ? ' active' : ''}`}
                onClick={() => setFilter('pending')}
              >
                Pending ({pendingRows.length})
              </button>
            </div>
            <span className="small muted">Showing {filtered.length} record{filtered.length === 1 ? '' : 's'}</span>
          </div>

          <div className="pay-history-desktop">
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Purpose</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Paystack Reference</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr key={p.id}>
                      <td>{fmtDateTime(p.created_at)}</td>
                      <td>
                        {p.payment_type === 'tenant_subscription'
                          ? 'Search access pass'
                          : 'Property listing fee'}
                      </td>
                      <td className="pay-tabular">{ghs(p.amount)}</td>
                      <td>
                        <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                        {p.refund_status !== 'none' && (
                          <>
                            {' '}
                            <Badge tone="warn">refund: {p.refund_status}</Badge>
                          </>
                        )}
                      </td>
                      <td className="small">
                        <span className="row" style={{ gap: '.35rem' }}>
                          <code>{p.reference}</code>
                          <button
                            type="button"
                            className="btn-inline-copy"
                            onClick={() => copyRef(p.reference)}
                            aria-label={`Copy reference ${p.reference}`}
                          >
                            {copiedRef === p.reference ? <Check size={13} /> : <Copy size={13} />}
                          </button>
                        </span>
                      </td>
                      <td>
                        {p.status === 'pending' && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={checkingRef === p.reference}
                            onClick={() => recheck(p.reference)}
                          >
                            <RefreshCw size={13} />
                            {checkingRef === p.reference ? 'Checking…' : 'Check status'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="pay-history-mobile">
            {filtered.map((p) => (
              <div key={p.id} className="card flat stack" style={{ gap: '.6rem' }}>
                <div className="row between">
                  <strong>
                    {p.payment_type === 'tenant_subscription'
                      ? 'Search access pass'
                      : 'Property listing fee'}
                  </strong>
                  <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                </div>
                <div className="row between">
                  <span className="pay-price-fig" style={{ fontSize: '1.35rem' }}>
                    {ghs(p.amount)}
                  </span>
                  <span className="small muted">{fmtDateTime(p.created_at)}</span>
                </div>
                <div className="row between" style={{ borderTop: '1px solid var(--line)', paddingTop: '.55rem' }}>
                  <code className="small" style={{ wordBreak: 'break-all' }}>{p.reference}</code>
                  <div className="row" style={{ gap: '.4rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => copyRef(p.reference)}
                    >
                      {copiedRef === p.reference ? <Check size={13} /> : <Copy size={13} />}
                      Copy
                    </button>
                    {p.status === 'pending' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={checkingRef === p.reference}
                        onClick={() => recheck(p.reference)}
                      >
                        {checkingRef === p.reference ? 'Checking…' : 'Verify'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

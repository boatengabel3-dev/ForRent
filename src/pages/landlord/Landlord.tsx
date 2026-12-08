import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { Plus, Languages } from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { Badge, DashboardCardSkeleton, Empty, TableSkeleton } from '../../components/Common'
import { BarChart } from '../../components/Charts'
import { TranslatePanel } from '../../components/TranslatePanel'
import { AudioTranscribeControl } from '../../components/AudioTranscribeControl'
import { fmtDate, fmtDateTime, ghs } from '../../lib/format'
import { LISTING_STATUS_LABEL, statusTone, typeLabel, LANDLORD_FEE_FALLBACK } from '../../lib/constants'
import { startCheckout } from '../../lib/payments'
import { useToast } from '../../lib/toast'
import { errMsg, useSettings } from '../../lib/hooks'
import { GettingStarted } from '../../features/tour/GettingStarted'
import { TOUR_ANCHORS } from '../../features/tour/anchors'

export default function Landlord({ page }: { page: string }) {
  if (page === 'analytics') return <Analytics />
  if (page === 'inquiries') return <Inquiries />
  return <MyProperties />
}

const useMine = () => {
  const { profile } = useAuth()
  return useQuery({
    queryKey: ['my-properties', profile?.id],
    enabled: isConfigured && Boolean(profile?.id),
    queryFn: async () =>
      (
        await supabase
          .from('properties')
          .select('id,title,property_type,city,monthly_rent,listing_status,listing_paid,review_note,expires_at,created_at,is_seed')
          .eq('landlord_id', profile!.id)
          .order('created_at', { ascending: false })
      ).data ?? [],
  })
}

function MyProperties() {
  const q = useMine()
  const qc = useQueryClient()
  const toast = useToast()
  const s = useSettings()
  const fee = Number(s.data?.landlord_fee_pesewas ?? LANDLORD_FEE_FALLBACK)
  const act = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from('properties').update({ listing_status: status }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-properties'] }),
    onError: (e) => toast(errMsg(e), 'bad'),
  })
  const del = async (id: string) => {
    if (!confirm('Delete this draft?')) return
    const { error } = await supabase.from('properties').delete().eq('id', id)
    error ? toast(errMsg(error), 'bad') : qc.invalidateQueries({ queryKey: ['my-properties'] })
  }
  const pay = async (id: string) => {
    try {
      await startCheckout('property_listing', id, {
        onVerified: () => {
          toast('Listing fee confirmed. Sent for approval.', 'ok')
          qc.invalidateQueries({ queryKey: ['my-properties'] })
        },
      })
    } catch (e) {
      toast(errMsg(e), 'bad')
    }
  }
  return (
    <div className="stack" style={{ gap: '1.15rem' }}>
      <GettingStarted />
      <AnimatePresence mode="wait">
        {q.isLoading ? (
          <TableSkeleton key="ll-props-skel" rows={4} cols={5} />
        ) : !q.data?.length ? (
          <motion.div key="ll-props-empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Empty title="You have not added a property yet">
              <Link
                className="btn btn-gold"
                to="/landlord/properties/new"
                data-tour={TOUR_ANCHORS.LANDLORD_ADD}
              >
                Add your first property
              </Link>
            </Empty>
          </motion.div>
        ) : (
          <motion.div
            key="ll-props-data"
            className="stack"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
          >
        <div className="row between">
          <p className="muted" style={{ margin: 0 }}>
            {q.data.length} {q.data.length === 1 ? 'listing' : 'listings'}
          </p>
          <Link
            className="btn btn-gold btn-sm"
            to="/landlord/properties/new"
            data-tour={TOUR_ANCHORS.LANDLORD_ADD}
          >
            <Plus size={15} />
            Add Property
          </Link>
        </div>
        <div className="table-wrap" data-tour={TOUR_ANCHORS.LANDLORD_TABLE}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Property</th>
              <th>Rent</th>
              <th>Status</th>
              <th>Expires</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {q.data.map((p: any) => {
              const unpaid = ['draft', 'awaiting_payment', 'expired'].includes(p.listing_status) && !p.listing_paid
              return (
                <tr key={p.id}>
                  <td>
                    <b>{p.title}</b>
                    <div className="small muted">
                      {typeLabel(p.property_type)} · {p.city}
                      {p.is_seed && ' · sample'}
                    </div>
                    {p.review_note && (
                      <div className="small" style={{ color: 'var(--danger)' }}>
                        Admin note: {p.review_note}
                      </div>
                    )}
                  </td>
                  <td>{ghs(p.monthly_rent)}</td>
                  <td>
                    <Badge tone={statusTone(p.listing_status)}>{LISTING_STATUS_LABEL[p.listing_status]}</Badge>
                  </td>
                  <td>{fmtDate(p.expires_at)}</td>
                  <td>
                    <div className="row">
                      {unpaid && (
                        <button className="btn btn-gold btn-sm" onClick={() => pay(p.id)}>
                          Pay {ghs(fee)}
                        </button>
                      )}
                      {['draft', 'awaiting_payment', 'rejected', 'changes_requested', 'published', 'rented'].includes(
                        p.listing_status,
                      ) && (
                        <Link className="btn btn-ghost btn-sm" to={`/landlord/properties/${p.id}/edit`}>
                          Edit
                        </Link>
                      )}
                      {['rejected', 'changes_requested'].includes(p.listing_status) && p.listing_paid && (
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => act.mutate({ id: p.id, status: 'pending_approval' })}
                        >
                          Resubmit
                        </button>
                      )}
                      {p.listing_status === 'published' && (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => act.mutate({ id: p.id, status: 'rented' })}
                        >
                          Mark rented
                        </button>
                      )}
                      {p.listing_status === 'rented' && (
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => act.mutate({ id: p.id, status: 'published' })}
                        >
                          Mark available
                        </button>
                      )}
                      {['draft', 'awaiting_payment'].includes(p.listing_status) && (
                        <button className="btn btn-ghost btn-sm" onClick={() => del(p.id)}>
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Analytics() {
  const q = useQuery({
    queryKey: ['landlord-analytics'],
    queryFn: async () => ((await supabase.rpc('landlord_analytics')).data ?? []) as any[],
  })
  const short = (t: string) => (t.length > 10 ? t.slice(0, 9) + '…' : t)
  return (
    <AnimatePresence mode="wait">
      {q.isLoading ? (
        <DashboardCardSkeleton key="ll-an-skel" count={2} />
      ) : !q.data?.length ? (
        <motion.div key="ll-an-empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <Empty title="No data yet">
            <p>Analytics appear once you have listings.</p>
          </Empty>
        </motion.div>
      ) : (
        <motion.div
          key="ll-an-data"
          className="stack"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24 }}
        >
          <div className="grid g3">
            {[
              ['Views', 'views'],
              ['Saves', 'saves'],
              ['Enquiries', 'inquiries'],
            ].map(([l, k]) => (
              <div className="chart" key={k}>
                <h3>{l} per property</h3>
                <BarChart data={q.data!.map((r) => ({ label: short(r.title), value: Number(r[k]) }))} />
              </div>
            ))}
          </div>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Views</th>
                  <th>Saves</th>
                  <th>Enquiries</th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((r) => (
                  <tr key={r.property_id}>
                    <td>{r.title}</td>
                    <td>{r.views}</td>
                    <td>{r.saves}</td>
                    <td>{r.inquiries}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Inquiries() {
  const qc = useQueryClient()
  const toast = useToast()
  const [reply, setReply] = useState<Record<string, string>>({})
  const [showTr, setShowTr] = useState<Record<string, boolean>>({})
  const q = useQuery({
    queryKey: ['landlord-inquiries'],
    queryFn: async () =>
      (await supabase.from('property_inquiries').select('*, properties(title)').order('created_at', { ascending: false })).data ??
      [],
  })
  const send = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('property_inquiries').update({ landlord_reply: reply[id] }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      toast('Reply sent.', 'ok')
      qc.invalidateQueries({ queryKey: ['landlord-inquiries'] })
    },
    onError: (e) => toast(errMsg(e), 'bad'),
  })
  const close = async (id: string) => {
    await supabase.from('property_inquiries').update({ status: 'closed' }).eq('id', id)
    qc.invalidateQueries({ queryKey: ['landlord-inquiries'] })
  }
  return (
    <div className="stack" data-tour={TOUR_ANCHORS.LANDLORD_INQUIRIES_MAIN}>
      <AnimatePresence mode="wait">
        {q.isLoading ? (
          <DashboardCardSkeleton key="ll-inq-skel" count={2} />
        ) : !q.data?.length ? (
          <motion.div key="ll-inq-empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Empty title="No enquiries yet">
              <p>When a tenant messages you about a listing it will appear here.</p>
            </Empty>
          </motion.div>
        ) : (
          <motion.div
            key="ll-inq-data"
            className="stack"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
          >
      {q.data.map((i: any) => (
        <div className="card flat" key={i.id}>
          <div className="row between">
            <div>
              <b>{i.tenant_name || 'Tenant'}</b> <span className="muted small">about {i.properties?.title}</span>
            </div>
            <Badge tone={i.status === 'new' ? 'warn' : i.status === 'replied' ? 'ok' : ''}>{i.status}</Badge>
          </div>
          <p style={{ margin: '.6rem 0' }}>{i.message}</p>
          <div className="row between">
            <div className="row small muted">
              {i.tenant_phone && <a href={`tel:${i.tenant_phone}`}>{i.tenant_phone}</a>}
              <span>{fmtDateTime(i.created_at)}</span>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowTr((cur) => ({ ...cur, [i.id]: !cur[i.id] }))}
            >
              <Languages size={14} /> {showTr[i.id] ? 'Hide translation' : 'Translate message'}
            </button>
          </div>
          {showTr[i.id] && (
            <div style={{ marginTop: '.75rem' }}>
              <TranslatePanel
                originalText={i.message}
                contextLabel="tenant inquiry message"
                title="Translate Tenant Message"
              />
            </div>
          )}
          {i.landlord_reply ? (
            <p className="alert ok" style={{ marginTop: '.6rem' }}>
              Your reply: {i.landlord_reply}
            </p>
          ) : (
            i.status !== 'closed' && (
              <div className="stack" style={{ marginTop: '.6rem', gap: '.45rem' }}>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input
                    className="input"
                    placeholder="Write a reply…"
                    aria-label="Reply"
                    value={reply[i.id] ?? ''}
                    onChange={(e) => setReply({ ...reply, [i.id]: e.target.value })}
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={(reply[i.id] ?? '').trim().length < 2}
                    onClick={() => send.mutate(i.id)}
                  >
                    Reply
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => close(i.id)}>
                    Close
                  </button>
                </div>
                <AudioTranscribeControl
                  label="Dictate reply"
                  compact
                  onTranscript={(txt) =>
                    setReply((cur) => ({ ...cur, [i.id]: cur[i.id] ? `${cur[i.id]} ${txt}` : txt }))
                  }
                />
              </div>
            )
          )}
        </div>
      ))}
        </motion.div>
      )}
    </AnimatePresence>
    </div>
  )
}

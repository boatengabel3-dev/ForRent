import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarX,
  ClipboardCheck,
  Compass,
  Download,
  Flag,
  Home,
  Languages,
  Mail,
  MessageSquare,
  Mic,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Users as UsersIcon,
  Wallet,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { getSupabaseHostLabel } from '../../lib/adminAccess'
import { apiJson } from '../../lib/aiClient'
import { Badge, DashboardCardSkeleton, Empty, Kpi, KpiSkeleton, Modal, Pager, TableSkeleton } from '../../components/Common'
import { BarChart, HBars, LineChart } from '../../components/Charts'
import { csv, download, fmtDate, fmtDateTime, ghs } from '../../lib/format'
import { LISTING_STATUS_LABEL, statusTone, typeLabel } from '../../lib/constants'
import { errMsg } from '../../lib/hooks'
import { useToast } from '../../lib/toast'
import { TOUR_ANCHORS } from '../../features/tour/anchors'

export default function Admin({ page }: { page: string }) {
  switch (page) {
    case 'users': return <UsersPage />
    case 'tenants': return <UsersPage role="tenant" />
    case 'landlords': return <UsersPage role="landlord" />
    case 'properties': return <PropertiesPage />
    case 'approvals': return <PropertiesPage approvals />
    case 'payments': return <PaymentsPage />
    case 'revenue': return <Analytics full />
    case 'reports': return <ReportsPage />
    case 'announcements': return <Announcements />
    case 'content': return <ContentPage />
    case 'settings': return <SettingsPage />
    case 'audit': return <AuditPage />
    default: return <Overview />
  }
}

const rpcErr = (toast: (m: string, t?: any) => void) => (e: unknown) => toast(errMsg(e), 'bad')
async function rpc(name: string, args: object) { const { error, data } = await supabase.rpc(name, args); if (error) throw error; return data }

/* ---------------- Comprehensive Website Overview ---------------- */
function Overview() {
  const qc = useQueryClient()
  const toast = useToast()

  const k = useQuery({
    queryKey: ['admin-kpis'],
    queryFn: async () => ((await rpc('admin_kpis', {})) ?? {}) as any,
  })

  const snapshot = useQuery({
    queryKey: ['admin-website-snapshot'],
    queryFn: async () => {
      const nowIso = new Date().toISOString()
      const [
        usersRes,
        subsCountRes,
        subsListRes,
        pendingPropsRes,
        recentPropsRes,
        paymentsRes,
        reportsRes,
        inquiriesCountRes,
        inquiriesRes,
        messagesRes,
        pendingVerifyRes,
        auditRes,
      ] = await Promise.all([
        supabase.from('profiles').select('id,full_name,email,role,account_status,created_at').order('created_at', { ascending: false }).limit(6),
        supabase.from('tenant_subscriptions').select('id', { count: 'exact', head: true }).eq('status', 'active').gt('expires_at', nowIso),
        supabase.from('tenant_subscriptions').select('id,status,starts_at,expires_at,profiles:tenant_id(full_name,email,role)').eq('status', 'active').gt('expires_at', nowIso).order('starts_at', { ascending: false }).limit(6),
        supabase.from('properties').select('id,title,city,region,monthly_rent,listing_status,created_at,profiles:landlord_id(full_name,email),property_images(count)').eq('listing_status', 'pending_approval').order('created_at', { ascending: false }).limit(5),
        supabase.from('properties').select('id,title,city,region,monthly_rent,listing_status,created_at').order('created_at', { ascending: false }).limit(6),
        supabase.from('payments').select('id,reference,payment_type,amount,status,created_at,profiles:user_id(full_name,email)').order('created_at', { ascending: false }).limit(6),
        supabase.from('property_reports').select('id,reason,status,created_at,properties(id,title),profiles:reporter_id(email)').in('status', ['open', 'reviewing']).order('created_at', { ascending: false }).limit(5),
        supabase.from('property_inquiries').select('id', { count: 'exact', head: true }),
        supabase.from('property_inquiries').select('id,status,created_at,properties(id,title),profiles:tenant_id(full_name,email)').order('created_at', { ascending: false }).limit(5),
        supabase.from('contact_messages').select('id,name,email,subject,status,created_at').eq('status', 'new').order('created_at', { ascending: false }).limit(5),
        supabase.from('landlord_profiles').select('landlord_id,location,verification_status,profiles:landlord_id(full_name,email)').eq('verification_status', 'pending').limit(5),
        supabase.from('admin_audit_logs').select('id,action,target_type,created_at,profiles:admin_id(email)').order('created_at', { ascending: false }).limit(6),
      ])

      return {
        users: usersRes.data ?? [],
        activePassesCount: subsCountRes.count ?? 0,
        activePasses: subsListRes.data ?? [],
        pendingProps: pendingPropsRes.data ?? [],
        recentProps: recentPropsRes.data ?? [],
        payments: paymentsRes.data ?? [],
        openReports: reportsRes.data ?? [],
        inquiriesCount: inquiriesCountRes.count ?? 0,
        inquiries: inquiriesRes.data ?? [],
        newMessages: messagesRes.data ?? [],
        pendingVerifications: pendingVerifyRes.data ?? [],
        auditLogs: auditRes.data ?? [],
      }
    },
  })

  const approveProperty = useMutation({
    mutationFn: (id: string) => rpc('admin_review_property', { p_id: id, p_decision: 'approve', p_note: null }),
    onSuccess: () => {
      toast('Listing approved and published.', 'ok')
      qc.invalidateQueries({ queryKey: ['admin-website-snapshot'] })
      qc.invalidateQueries({ queryKey: ['admin-kpis'] })
      qc.invalidateQueries({ queryKey: ['admin-props'] })
    },
    onError: rpcErr(toast),
  })

  const resolveReport = useMutation({
    mutationFn: (v: { id: string; status: string }) => rpc('admin_resolve_report', { p_id: v.id, p_status: v.status, p_note: null }),
    onSuccess: () => {
      toast('Report updated.', 'ok')
      qc.invalidateQueries({ queryKey: ['admin-website-snapshot'] })
      qc.invalidateQueries({ queryKey: ['admin-kpis'] })
      qc.invalidateQueries({ queryKey: ['admin-reports'] })
    },
    onError: rpcErr(toast),
  })

  const markMessageHandled = async (id: string) => {
    const { error } = await supabase.from('contact_messages').update({ status: 'handled' }).eq('id', id)
    if (error) {
      toast(error.message, 'bad')
      return
    }
    toast('Message marked handled.', 'ok')
    qc.invalidateQueries({ queryKey: ['admin-website-snapshot'] })
    qc.invalidateQueries({ queryKey: ['admin-contact'] })
  }

  const refreshAll = () => {
    qc.invalidateQueries({ queryKey: ['admin-kpis'] })
    qc.invalidateQueries({ queryKey: ['admin-website-snapshot'] })
    qc.invalidateQueries({ queryKey: ['admin-analytics'] })
    qc.invalidateQueries({ queryKey: ['admin-ai-metrics'] })
    qc.invalidateQueries({ queryKey: ['admin-tour-stats'] })
  }

  const loadingAll = k.isLoading

  const d = k.data ?? {}
  const s = snapshot.data

  const quickLinks = [
    {
      to: '/admin/approvals',
      label: 'Pending Approvals',
      sub: 'Listings awaiting review',
      count: d.pending_approvals ?? s?.pendingProps.length ?? 0,
      Icon: ClipboardCheck,
      attention: (d.pending_approvals ?? 0) > 0,
    },
    {
      to: '/admin/reports',
      label: 'Open Reports',
      sub: 'Flagged listings',
      count: d.pending_reports ?? s?.openReports.length ?? 0,
      Icon: Flag,
      attention: (d.pending_reports ?? 0) > 0,
    },
    {
      to: '/admin/landlords',
      label: 'Landlord IDs',
      sub: 'Pending verification',
      count: s?.pendingVerifications.length ?? 0,
      Icon: UserCheck,
      attention: (s?.pendingVerifications.length ?? 0) > 0,
    },
    {
      to: '/admin/announcements',
      label: 'Contact Inbox',
      sub: 'Unread messages',
      count: s?.newMessages.length ?? 0,
      Icon: Mail,
      attention: (s?.newMessages.length ?? 0) > 0,
    },
    {
      to: '/admin/payments',
      label: 'Paystack Payments',
      sub: 'Verified transactions',
      count: d.successful_payments ?? 0,
      Icon: Wallet,
      attention: false,
    },
    {
      to: '/admin/settings',
      label: 'Platform Settings',
      sub: 'Fees, days & support',
      count: null,
      Icon: Settings,
      attention: false,
    },
  ]

  return (
    <AnimatePresence mode="wait">
      {loadingAll ? (
        <motion.div
          key="admin-overview-skel"
          className="admin-overview-section"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <KpiSkeleton count={12} />
          <DashboardCardSkeleton count={4} />
        </motion.div>
      ) : (
        <motion.div
          key="admin-overview-live"
          className="admin-overview-section"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
      {/* Toolbar & Refresh */}
      <div className="row between">
        <div>
          <div className="row" style={{ gap: '.55rem', flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: '1.35rem' }}>ForRent Website Overview</h2>
            {getSupabaseHostLabel() && (
              <span className="admin-supabase-pill" title={`Connected to ${getSupabaseHostLabel()}`}>
                <BadgeCheck size={13} />
                Supabase Live · {getSupabaseHostLabel()}
              </span>
            )}
          </div>
          <p className="small muted" style={{ margin: '.15rem 0 0' }}>
            Live snapshot across accounts, active Paystack access passes, listings, inquiries, moderation, and revenue.
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={refreshAll}>
          <RefreshCw size={14} />
          Refresh snapshot
        </button>
      </div>
      {k.isError && <div className="alert bad">{errMsg(k.error)}</div>}

      {/* Quick Command Cards */}
      <div className="admin-quick-grid">
        {quickLinks.map((q) => (
          <motion.div
            key={q.to}
            whileHover={{ y: -4, rotateX: 3, scale: 1.015 }}
            whileTap={{ scale: 0.975, y: 1 }}
            transition={{ type: 'spring', stiffness: 340, damping: 24 }}
            style={{ transformPerspective: 800 }}
          >
            <Link
              to={q.to}
              className={`admin-quick-card${q.attention ? ' attention' : ''}`}
            >
              <div className="admin-quick-left">
                <span className="admin-quick-icon" aria-hidden="true">
                  <q.Icon size={17} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="admin-quick-label">{q.label}</div>
                  <div className="admin-quick-sub">{q.sub}</div>
                </div>
              </div>
              {q.count !== null ? (
                <span className="admin-quick-count">{q.count}</span>
              ) : (
                <ArrowRight size={16} color="var(--ink-soft)" />
              )}
            </Link>
          </motion.div>
        ))}
      </div>

      {/* Full Website KPI Grid */}
      <div className="kpis" data-tour={TOUR_ANCHORS.ADMIN_KPIS}>
        <Kpi label="Total users" value={d.total_users ?? 0} icon={<UsersIcon size={14} />} />
        <Kpi label="Tenants" value={d.tenants ?? 0} />
        <Kpi label="Landlords" value={d.landlords ?? 0} />
        <Kpi label="Active access passes" value={s?.activePassesCount ?? 0} icon={<BadgeCheck size={14} />} />
        <Kpi label="Total properties" value={d.properties ?? 0} icon={<Building2 size={14} />} />
        <Kpi label="Published listings" value={d.published ?? 0} icon={<Home size={14} />} />
        <Kpi label="Pending approvals" value={d.pending_approvals ?? 0} icon={<ClipboardCheck size={14} />} />
        <Kpi label="Successful payments" value={d.successful_payments ?? 0} icon={<BadgeCheck size={14} />} />
        <Kpi label="Total revenue" value={ghs(d.revenue ?? 0)} icon={<Wallet size={14} />} />
        <Kpi label="Tenant inquiries" value={s?.inquiriesCount ?? 0} icon={<MessageSquare size={14} />} />
        <Kpi label="Pending reports" value={d.pending_reports ?? 0} icon={<Flag size={14} />} />
        <Kpi label="Expired listings" value={d.expired ?? 0} icon={<CalendarX size={14} />} />
      </div>

      {/* Moderation & Inbox Action Queues */}
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <section className="card">
          <div className="admin-panel-head">
            <h3>
              <ClipboardCheck size={17} color="var(--ink-accent)" />
              Listings Awaiting Approval
            </h3>
            <Link to="/admin/approvals" className="admin-panel-link">
              All approvals <ArrowRight size={14} />
            </Link>
          </div>
          {snapshot.isLoading ? (
            <DashboardCardSkeleton count={1} />
          ) : s?.pendingProps.length ? (
            <div className="admin-mini-list">
              {s.pendingProps.map((p: any) => (
                <div className="admin-mini-row" key={p.id}>
                  <div className="admin-mini-info">
                    <span className="admin-mini-title">{p.title}</span>
                    <span className="admin-mini-meta">
                      {p.city}, {p.region} · {ghs(p.monthly_rent)}/mo · {p.profiles?.email ?? 'Landlord'}
                    </span>
                  </div>
                  <div className="admin-mini-right">
                    <Link to={`/properties/${p.id}`} className="btn btn-ghost btn-sm">
                      Review
                    </Link>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={approveProperty.isPending}
                      onClick={() => approveProperty.mutate(p.id)}
                    >
                      Approve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted" style={{ margin: 0 }}>
              All submitted listings have been reviewed.
            </p>
          )}
        </section>

        <section className="card">
          <div className="admin-panel-head">
            <h3>
              <ShieldAlert size={17} color="var(--ink-accent)" />
              Reports, ID Verifications & Inbox
            </h3>
            <Link to="/admin/reports" className="admin-panel-link">
              Open queue <ArrowRight size={14} />
            </Link>
          </div>
          {snapshot.isLoading ? (
            <DashboardCardSkeleton count={1} />
          ) : (
            <div className="admin-mini-list">
              {s?.openReports.map((r: any) => (
                <div className="admin-mini-row" key={`rep-${r.id}`}>
                  <div className="admin-mini-info">
                    <span className="admin-mini-title">
                      Report: {r.properties?.title ?? 'Removed property'}
                    </span>
                    <span className="admin-mini-meta">
                      {r.reason?.replaceAll('_', ' ')} · {r.profiles?.email ?? 'Reporter'}
                    </span>
                  </div>
                  <div className="admin-mini-right">
                    <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => resolveReport.mutate({ id: r.id, status: 'resolved' })}
                    >
                      Resolve
                    </button>
                  </div>
                </div>
              ))}

              {s?.pendingVerifications.map((v: any) => (
                <div className="admin-mini-row" key={`ver-${v.landlord_id}`}>
                  <div className="admin-mini-info">
                    <span className="admin-mini-title">
                      ID Verification: {v.profiles?.full_name || v.profiles?.email || 'Landlord'}
                    </span>
                    <span className="admin-mini-meta">
                      {v.location || 'Ghana'} · {v.profiles?.email}
                    </span>
                  </div>
                  <div className="admin-mini-right">
                    <Badge tone="warn">pending</Badge>
                    <Link to="/admin/landlords" className="btn btn-ghost btn-sm">
                      Inspect
                    </Link>
                  </div>
                </div>
              ))}

              {s?.newMessages.map((m: any) => (
                <div className="admin-mini-row" key={`msg-${m.id}`}>
                  <div className="admin-mini-info">
                    <span className="admin-mini-title">
                      Message: {m.subject || m.name}
                    </span>
                    <span className="admin-mini-meta">
                      {m.email} · {fmtDate(m.created_at)}
                    </span>
                  </div>
                  <div className="admin-mini-right">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => markMessageHandled(m.id)}
                    >
                      Mark handled
                    </button>
                  </div>
                </div>
              ))}

              {!s?.openReports.length && !s?.pendingVerifications.length && !s?.newMessages.length && (
                <p className="small muted" style={{ margin: 0 }}>
                  No pending reports, ID checks, or unread contact messages.
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Website Trends & Revenue Analytics */}
      <Analytics />

      {/* Real-time AI, Voice, Translation & Grounding Metrics */}
      <AiMetricsPanel />

      {/* Guided Tour Adoption & Conversion Analytics */}
      <TourAnalyticsPanel />

      {/* Live Website Activity Panels */}
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <section className="card">
          <div className="admin-panel-head">
            <h3>
              <UsersIcon size={17} color="var(--ink-accent)" />
              Recent Accounts & Active Passes
            </h3>
            <Link to="/admin/users" className="admin-panel-link">
              All users <ArrowRight size={14} />
            </Link>
          </div>
          {snapshot.isLoading ? (
            <DashboardCardSkeleton count={1} />
          ) : s?.users.length ? (
            <div className="admin-mini-list">
              {s.users.map((u: any) => (
                <div className="admin-mini-row" key={u.id}>
                  <div className="admin-mini-info">
                    <span className="admin-mini-title">{u.full_name || u.email}</span>
                    <span className="admin-mini-meta">
                      {u.email} · {u.role} · Joined {fmtDate(u.created_at)}
                    </span>
                  </div>
                  <div className="admin-mini-right">
                    <Badge tone={statusTone(u.account_status)}>{u.account_status}</Badge>
                  </div>
                </div>
              ))}
              {s.activePasses.length > 0 && (
                <div style={{ paddingTop: '.35rem' }}>
                  <div className="small muted" style={{ fontWeight: 700, marginBottom: '.4rem' }}>
                    Latest Active Website Passes ({s.activePassesCount} active)
                  </div>
                  {s.activePasses.slice(0, 3).map((sub: any) => (
                    <div className="admin-mini-row" key={sub.id} style={{ marginBottom: '.4rem' }}>
                      <div className="admin-mini-info">
                        <span className="admin-mini-title">
                          {sub.profiles?.full_name || sub.profiles?.email || 'Member'}
                        </span>
                        <span className="admin-mini-meta">
                          Expires {fmtDate(sub.expires_at)}
                        </span>
                      </div>
                      <Badge tone="ok">active</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="small muted" style={{ margin: 0 }}>
              No accounts found yet.
            </p>
          )}
        </section>

        <section className="card">
          <div className="admin-panel-head">
            <h3>
              <Wallet size={17} color="var(--ink-accent)" />
              Recent Paystack Transactions
            </h3>
            <Link to="/admin/payments" className="admin-panel-link">
              All payments <ArrowRight size={14} />
            </Link>
          </div>
          {snapshot.isLoading ? (
            <DashboardCardSkeleton count={1} />
          ) : s?.payments.length ? (
            <div className="admin-mini-list">
              {s.payments.map((p: any) => (
                <div className="admin-mini-row" key={p.id}>
                  <div className="admin-mini-info">
                    <span className="admin-mini-title">
                      {p.profiles?.full_name || p.profiles?.email || 'User'} · {ghs(p.amount)}
                    </span>
                    <span className="admin-mini-meta">
                      {p.payment_type === 'tenant_subscription' ? 'Website access' : 'Listing fee'} · {p.reference}
                    </span>
                  </div>
                  <div className="admin-mini-right">
                    <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted" style={{ margin: 0 }}>
              No Paystack payments recorded yet.
            </p>
          )}
        </section>

        <section className="card">
          <div className="admin-panel-head">
            <h3>
              <Building2 size={17} color="var(--ink-accent)" />
              Recent Properties
            </h3>
            <Link to="/admin/properties" className="admin-panel-link">
              All listings <ArrowRight size={14} />
            </Link>
          </div>
          {snapshot.isLoading ? (
            <DashboardCardSkeleton count={1} />
          ) : s?.recentProps.length ? (
            <div className="admin-mini-list">
              {s.recentProps.map((p: any) => (
                <div className="admin-mini-row" key={p.id}>
                  <div className="admin-mini-info">
                    <span className="admin-mini-title">{p.title}</span>
                    <span className="admin-mini-meta">
                      {p.city}, {p.region} · {ghs(p.monthly_rent)}/mo
                    </span>
                  </div>
                  <div className="admin-mini-right">
                    <Badge tone={statusTone(p.listing_status)}>
                      {LISTING_STATUS_LABEL[p.listing_status] ?? p.listing_status}
                    </Badge>
                    <Link to={`/properties/${p.id}`} className="btn btn-ghost btn-sm">
                      View
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted" style={{ margin: 0 }}>
              No properties listed yet.
            </p>
          )}
        </section>

        <section className="card">
          <div className="admin-panel-head">
            <h3>
              <ScrollText size={17} color="var(--ink-accent)" />
              Inquiries & Admin Audit Trail
            </h3>
            <Link to="/admin/audit" className="admin-panel-link">
              Full audit log <ArrowRight size={14} />
            </Link>
          </div>
          {snapshot.isLoading ? (
            <DashboardCardSkeleton count={1} />
          ) : (
            <div className="admin-mini-list">
              {s?.inquiries.slice(0, 3).map((inq: any) => (
                <div className="admin-mini-row" key={`inq-${inq.id}`}>
                  <div className="admin-mini-info">
                    <span className="admin-mini-title">
                      Inquiry: {inq.properties?.title || 'Listing'}
                    </span>
                    <span className="admin-mini-meta">
                      From {inq.profiles?.full_name || inq.profiles?.email || 'Tenant'} · {fmtDateTime(inq.created_at)}
                    </span>
                  </div>
                  <Badge tone={statusTone(inq.status)}>{inq.status}</Badge>
                </div>
              ))}

              {s?.auditLogs.slice(0, 3).map((log: any) => (
                <div className="admin-mini-row" key={`aud-${log.id}`}>
                  <div className="admin-mini-info">
                    <span className="admin-mini-title">{log.action}</span>
                    <span className="admin-mini-meta">
                      {log.profiles?.email ?? 'Admin'} · {log.target_type} · {fmtDateTime(log.created_at)}
                    </span>
                  </div>
                </div>
              ))}

              {!s?.inquiries.length && !s?.auditLogs.length && (
                <p className="small muted" style={{ margin: 0 }}>
                  No recent inquiries or admin actions recorded yet.
                </p>
              )}
            </div>
          )}
        </section>
      </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ---------------- Onboarding Tour Adoption & Conversion Metrics ---------------- */
function TourAnalyticsPanel() {
  const q = useQuery({
    queryKey: ['admin-tour-stats'],
    queryFn: async () => ((await rpc('admin_tour_stats', {})) ?? null) as {
      total_started: number
      total_completed: number
      total_skipped: number
      in_progress: number
      completion_rate: number
      skip_rate: number
      drop_offs?: Array<{ step_id: string; count: number }>
      conversion?: {
        completers_total: number
        completers_converted: number
        completers_rate: number
        non_completers_total: number
        non_completers_converted: number
        non_completers_rate: number
      }
    } | null,
  })

  const d = q.data

  return (
    <section className="card stack" data-tour={TOUR_ANCHORS.ADMIN_TOUR_ANALYTICS}>
      <div className="admin-panel-head">
        <h3>
          <Compass size={17} color="var(--ink-accent)" />
          Onboarding Tour Analytics
        </h3>
        <span className="small muted">Completion, drop-off steps &amp; first-action conversion</span>
      </div>

      {q.isLoading ? (
        <KpiSkeleton count={4} />
      ) : q.isError ? (
        <div className="alert">
          Run migration <code>008_tour_progress.sql</code> in Supabase SQL Editor to enable tour
          progress analytics.
        </div>
      ) : d ? (
        <>
          <div className="kpis">
            <Kpi label="Tours started" value={d.total_started ?? 0} />
            <Kpi label="Completion rate" value={`${d.completion_rate ?? 0}%`} />
            <Kpi label="Skip rate" value={`${d.skip_rate ?? 0}%`} />
            <Kpi label="In progress" value={d.in_progress ?? 0} />
          </div>

          <div className="grid g2" style={{ alignItems: 'start' }}>
            <div className="chart">
              <h3>Drop-offs by step</h3>
              <HBars
                data={(Array.isArray(d.drop_offs) ? d.drop_offs : []).map((item) => ({
                  label: item.step_id,
                  value: Number(item.count) || 0,
                }))}
              />
            </div>

            <div className="chart stack" style={{ gap: '.65rem' }}>
              <h3 style={{ marginBottom: 0 }}>First payment / listing conversion</h3>
              <p className="small muted" style={{ margin: 0 }}>
                Compares users who finished the tour against users who skipped or left early.
              </p>
              <HBars
                data={[
                  {
                    label: `Completed (${d.conversion?.completers_converted ?? 0}/${d.conversion?.completers_total ?? 0})`,
                    value: Number(d.conversion?.completers_rate ?? 0),
                  },
                  {
                    label: `Skipped / Incomplete (${d.conversion?.non_completers_converted ?? 0}/${d.conversion?.non_completers_total ?? 0})`,
                    value: Number(d.conversion?.non_completers_rate ?? 0),
                  },
                ]}
                format={(n) => `${n}%`}
              />
            </div>
          </div>
        </>
      ) : null}
    </section>
  )
}

/* ---------------- AI, Voice & Translation Usage Metrics ---------------- */
function AiMetricsPanel() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [userRole, setUserRole] = useState('')
  const [feature, setFeature] = useState('')
  const [status, setStatus] = useState('')

  const qs = useMemo(() => {
    const p = new URLSearchParams()
    if (from) p.set('from', new Date(`${from}T00:00:00`).toISOString())
    if (to) p.set('to', new Date(`${to}T23:59:59`).toISOString())
    if (userRole) p.set('userRole', userRole)
    if (feature) p.set('feature', feature)
    if (status) p.set('status', status)
    return p.toString()
  }, [from, to, userRole, feature, status])

  const q = useQuery({
    queryKey: ['admin-ai-metrics', qs],
    queryFn: () =>
      apiJson<{
        total: number
        avgLatencyMs: number
        byFeature: Record<string, number>
        byStatus: Record<string, number>
        byLanguage: Record<string, number>
        byRole: Record<string, number>
        recent: Array<{
          id: string
          feature: string
          status: string
          userRole: string
          language: string
          latencyMs?: number
          createdAt: string
          detail?: string
        }>
      }>(`/api/admin/ai-metrics${qs ? `?${qs}` : ''}`),
  })

  const d = q.data
  const byFeature = d?.byFeature ?? {}
  const byLanguage = d?.byLanguage ?? {}
  const recent = Array.isArray(d?.recent) ? d.recent : []
  const translationsCount = (byFeature.live_translate ?? 0) + (byFeature.text_translate ?? 0)
  const groundingCount = (byFeature.search_grounding ?? 0) + (byFeature.maps_grounding ?? 0)

  return (
    <section className="card stack">
      <div className="admin-panel-head">
        <h3>
          <Sparkles size={17} color="var(--ink-accent)" />
          AI, Voice & Ghanaian Language Activity
        </h3>
        <span className="small muted">Server-recorded usage (zero mock data)</span>
      </div>

      <div className="admin-ai-filters" role="search" aria-label="Filter AI usage metrics">
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="AI metrics from date" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="AI metrics to date" />
        <select className="input" value={userRole} onChange={(e) => setUserRole(e.target.value)} aria-label="Filter by user role">
          <option value="">All roles</option>
          <option value="tenant">Tenant</option>
          <option value="landlord">Landlord</option>
          <option value="guest">Guest</option>
          <option value="admin">Admin</option>
        </select>
        <select className="input" value={feature} onChange={(e) => setFeature(e.target.value)} aria-label="Filter by AI feature">
          <option value="">All AI features</option>
          <option value="voice_assistant">Voice Assistant</option>
          <option value="live_translate">Live Speech Translation</option>
          <option value="text_translate">Text Translation</option>
          <option value="audio_transcribe">Audio Transcription</option>
          <option value="voice_search">Voice Search</option>
          <option value="listing_draft">Landlord Voice Draft</option>
          <option value="search_grounding">Google Search Grounding</option>
          <option value="maps_grounding">Google Maps Grounding</option>
        </select>
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="success">Success</option>
          <option value="fallback">Fallback</option>
          <option value="error">Error</option>
        </select>
        {(from || to || userRole || feature || status) && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setFrom('')
              setTo('')
              setUserRole('')
              setFeature('')
              setStatus('')
            }}
          >
            Reset
          </button>
        )}
      </div>

      {q.isLoading ? (
        <KpiSkeleton count={5} />
      ) : q.isError ? (
        <p className="small muted" style={{ margin: 0 }}>
          Server AI usage metrics are unavailable on this host ({errMsg(q.error)}).
        </p>
      ) : d ? (
        <>
          <div className="kpis">
            <Kpi label="Total AI events" value={d.total ?? 0} icon={<Activity size={14} />} />
            <Kpi label="Voice assistant" value={byFeature.voice_assistant ?? 0} icon={<Mic size={14} />} />
            <Kpi label="Translations (Live + Text)" value={translationsCount} icon={<Languages size={14} />} />
            <Kpi label="Audio transcriptions" value={byFeature.audio_transcribe ?? 0} />
            <Kpi label="Search & Maps grounding" value={groundingCount} icon={<Sparkles size={14} />} />
            <Kpi label="Avg response latency" value={`${d.avgLatencyMs ?? 0} ms`} />
          </div>

          <div className="grid g2">
            <div className="chart">
              <h3>Usage by feature</h3>
              <HBars
                data={Object.entries(byFeature).map(([k, v]) => ({
                  label: k.replaceAll('_', ' '),
                  value: Number(v) || 0,
                }))}
              />
            </div>
            <div className="chart">
              <h3>Usage by language</h3>
              {Object.keys(byLanguage).length ? (
                <HBars
                  data={Object.entries(byLanguage).map(([k, v]) => ({
                    label: k.toUpperCase(),
                    value: Number(v) || 0,
                  }))}
                />
              ) : (
                <p className="small muted">No language events recorded for the selected filters yet.</p>
              )}
            </div>
          </div>

          {recent.length > 0 ? (
            <div className="table-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Feature</th>
                    <th>Role</th>
                    <th>Lang</th>
                    <th>Status</th>
                    <th>Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.slice(0, 12).map((e) => (
                    <tr key={e.id}>
                      <td className="small">{fmtDateTime(e.createdAt)}</td>
                      <td><b>{(e.feature ?? 'unknown').replaceAll('_', ' ')}</b></td>
                      <td>{e.userRole ?? '–'}</td>
                      <td>{(e.language ?? 'en').toUpperCase()}</td>
                      <td>
                        <Badge tone={e.status === 'success' ? 'ok' : e.status === 'fallback' ? 'warn' : 'bad'}>
                          {e.status ?? 'unknown'}
                        </Badge>
                      </td>
                      <td className="small">{e.latencyMs !== undefined ? `${e.latencyMs} ms` : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="small muted" style={{ margin: 0 }}>
              No AI, voice, or translation interactions recorded for these filters yet. Real interactions will populate automatically.
            </p>
          )}
        </>
      ) : null}
    </section>
  )
}

/* ---------------- Analytics with date filters ---------------- */
const iso = (d: Date) => d.toISOString()
function Analytics({ full }: { full?: boolean }) {
  const [preset, setPreset] = useState('30'); const [from, setFrom] = useState(''); const [to, setTo] = useState('')
  const range = useMemo(() => {
    const end = new Date(); end.setHours(23, 59, 59, 999)
    if (preset === 'custom' && from && to) return { f: new Date(from + 'T00:00:00'), t: new Date(to + 'T23:59:59') }
    const days = preset === 'today' ? 0 : Number(preset === 'custom' ? 30 : preset); const s = new Date(); s.setDate(s.getDate() - days); s.setHours(0, 0, 0, 0)
    return { f: s, t: end }
  }, [preset, from, to])
  const q = useQuery({ queryKey: ['admin-analytics', range.f.toISOString(), range.t.toISOString()], queryFn: async () => ((await rpc('admin_analytics', { p_from: iso(range.f), p_to: iso(range.t) })) ?? null) as any })
  const a = q.data
  const lbl = (d: string) => String(d ?? '').slice(5)
  const monthly = useMemo(() => { const m: Record<string, number> = {}; (a?.revenue ?? []).forEach((r: any) => { const k = String(r?.day ?? '').slice(0, 7); if (k) m[k] = (m[k] ?? 0) + Number(r.amount || 0) }); return Object.entries(m).map(([label, value]) => ({ label, value })) }, [a])
  const ok = (a?.payments_by_status ?? []).find((s: any) => s.status === 'successful')?.count ?? 0, bad = (a?.payments_by_status ?? []).filter((s: any) => ['failed', 'abandoned'].includes(s.status)).reduce((n: number, s: any) => n + (s.count ?? 0), 0)
  return (
    <div className="stack">
      <div className="toolbar">
        <select className="input" value={preset} onChange={(e) => setPreset(e.target.value)} aria-label="Date range"><option value="today">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="custom">Custom range</option></select>
        {preset === 'custom' && <><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" /><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" /></>}
      </div>
      <AnimatePresence mode="wait">
        {q.isLoading ? (
          <DashboardCardSkeleton key="an-skel" count={4} />
        ) : q.isError ? (
          <div key="an-err" className="alert bad">{errMsg(q.error)}</div>
        ) : (
          a && (
            <motion.div
              key="an-live"
              className="grid g2"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24 }}
            >
              <div className="chart"><h3>User registrations</h3><LineChart data={(a.registrations ?? []).map((r: any) => ({ label: lbl(r.day), ...r }))} series={[{ key: 'tenants', color: '#39A977', name: 'Tenants' }, { key: 'landlords', color: '#D4A84F', name: 'Landlords' }]} /></div>
              <div className="chart"><h3>Daily revenue (GH₵)</h3><LineChart data={(a.revenue ?? []).map((r: any) => ({ label: lbl(r.day), amount: Number(r.amount) / 100 }))} series={[{ key: 'amount', color: '#D68868', name: 'Revenue' }]} /></div>
              {full && <div className="chart"><h3>Monthly revenue (GH₵)</h3><BarChart data={monthly.map((m) => ({ label: m.label, value: m.value / 100 }))} color="#D68868" /></div>}
              <div className="chart"><h3>Property listing trend</h3><LineChart data={(a.listings ?? []).map((r: any) => ({ label: lbl(r.day), ...r }))} series={[{ key: 'count', color: '#E2B85F', name: 'New properties' }]} /></div>
              <div className="chart"><h3>Payments by category</h3><HBars data={(a.payments_by_type ?? []).map((p: any) => ({ label: p.type === 'tenant_subscription' ? 'Access pass' : 'Listing fees', value: Number(p.amount) / 100 }))} format={(n) => 'GH₵' + n.toLocaleString()} /></div>
              <div className="chart"><h3>Successful vs failed payments</h3><BarChart data={[{ label: 'Successful', value: ok }, { label: 'Failed / abandoned', value: bad }]} color="#39A977" /></div>
              <div className="chart"><h3>Properties by region</h3><HBars data={(a.properties_by_region ?? []).map((r: any) => ({ label: r.region, value: r.count }))} /></div>
            </motion.div>
          )
        )}
      </AnimatePresence>
    </div>
  )
}

/* ---------------- Users ---------------- */
function UsersPage({ role }: { role?: 'tenant' | 'landlord' }) {
  const qc = useQueryClient(); const toast = useToast(); const [search, setSearch] = useState(''); const [rf, setRf] = useState(role ?? ''); const [page, setPage] = useState(0); const [sel, setSel] = useState<any>(null)
  const q = useQuery({ queryKey: ['admin-users', rf, search, page], queryFn: async () => {
    let b = supabase.from('profiles').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range(page * 20, page * 20 + 19)
    if (rf) b = b.eq('role', rf); if (search.trim()) { const s = search.replace(/[%,()*]/g, ' ').trim(); b = b.or(`full_name.ilike.%${s}%,email.ilike.%${s}%`) }
    const { data, count, error } = await b; if (error) throw error
    const ids = (data ?? []).filter((u: any) => u.role === 'landlord').map((u: any) => u.id)
    const lp = ids.length ? (await supabase.from('landlord_profiles').select('*').in('landlord_id', ids)).data ?? [] : []
    return { rows: (data ?? []).map((u: any) => ({ ...u, lp: lp.find((l: any) => l.landlord_id === u.id) })), count: count ?? 0 }
  } })
  const setStatus = useMutation({ mutationFn: (v: { id: string; status: string }) => rpc('admin_set_account_status', { p_user: v.id, p_status: v.status }), onSuccess: () => { toast('Account updated.', 'ok'); qc.invalidateQueries({ queryKey: ['admin-users'] }); qc.invalidateQueries({ queryKey: ['admin-kpis'] }); qc.invalidateQueries({ queryKey: ['admin-website-snapshot'] }) }, onError: rpcErr(toast) })
  return (<>
    <div className="toolbar"><input className="input" placeholder="Search name or email" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0) }} aria-label="Search users" />
      {!role && <select className="input" value={rf} onChange={(e) => { setRf(e.target.value); setPage(0) }} aria-label="Role"><option value="">All roles</option><option value="tenant">Tenants</option><option value="landlord">Landlords</option><option value="admin">Admins</option></select>}</div>
    {q.isLoading ? <TableSkeleton rows={5} cols={6} /> : !q.data?.rows.length ? <Empty title="No users found" /> : (<>
      <div className="table-wrap"><table className="tbl"><thead><tr><th>Name</th><th>Email / phone</th><th>Role</th><th>Status</th>{rf === 'landlord' && <th>Verification</th>}<th>Joined</th><th /></tr></thead><tbody>
        {q.data.rows.map((u: any) => (<tr key={u.id}><td><b>{u.full_name || '–'}</b></td><td>{u.email}<div className="small muted">{u.phone}</div></td><td>{u.role}</td><td><Badge tone={statusTone(u.account_status)}>{u.account_status}</Badge></td>
          {rf === 'landlord' && <td><Badge tone={statusTone(u.lp?.verification_status ?? '')}>{u.lp?.verification_status ?? '–'}</Badge></td>}<td>{fmtDate(u.created_at)}</td>
          <td><div className="row"><button className="btn btn-ghost btn-sm" onClick={() => setSel(u)}>View</button>{u.role !== 'admin' && (u.account_status === 'active' ? <button className="btn btn-danger btn-sm" onClick={() => confirm(`Suspend ${u.email}?`) && setStatus.mutate({ id: u.id, status: 'suspended' })}>Suspend</button> : <button className="btn btn-primary btn-sm" onClick={() => setStatus.mutate({ id: u.id, status: 'active' })}>Reactivate</button>)}</div></td></tr>))}</tbody></table></div>
      <Pager page={page} setPage={setPage} total={q.data.count} size={20} /></>)}
    {sel && <UserModal u={sel} onClose={() => setSel(null)} />}
  </>)
}

function UserModal({ u, onClose }: { u: any; onClose: () => void }) {
  const qc = useQueryClient(); const toast = useToast()
  const pays = useQuery({ queryKey: ['admin-user-pays', u.id], queryFn: async () => (await supabase.from('payments').select('*').eq('user_id', u.id).order('created_at', { ascending: false })).data ?? [] })
  const lp = useQuery({ queryKey: ['admin-lp', u.id], enabled: u.role === 'landlord', queryFn: async () => ((await supabase.from('landlord_profiles').select('*').eq('landlord_id', u.id).maybeSingle()).data ?? null) as any })
  const verify = useMutation({ mutationFn: (status: string) => rpc('admin_set_landlord_verification', { p_user: u.id, p_status: status }), onSuccess: () => { toast('Verification updated.', 'ok'); lp.refetch(); qc.invalidateQueries({ queryKey: ['admin-users'] }); qc.invalidateQueries({ queryKey: ['admin-website-snapshot'] }); qc.invalidateQueries({ queryKey: ['admin-kpis'] }) }, onError: rpcErr(toast) })
  const openDoc = async () => { const { data, error } = await supabase.storage.from('verification-documents').createSignedUrl(lp.data.id_document_path, 120); error ? toast(error.message, 'bad') : window.open(data.signedUrl, '_blank', 'noopener') }
  return (
    <Modal open onClose={onClose} title={u.full_name || u.email}>
      <div className="stack small"><div>{u.email} · {u.phone ?? 'no phone'} · {u.role}</div>
        {u.role === 'landlord' && lp.data && <div className="card flat"><div className="row between"><span>Verification: <Badge tone={statusTone(lp.data.verification_status)}>{lp.data.verification_status}</Badge></span>{lp.data.id_document_path && <button className="btn btn-ghost btn-sm" onClick={openDoc}>Open ID document</button>}</div>
          <p className="muted">Ownership: {lp.data.ownership_status ?? '–'} · {lp.data.location ?? '–'}</p>
          <div className="row"><button className="btn btn-primary btn-sm" disabled={!lp.data.id_document_path} onClick={() => verify.mutate('verified')}>Mark verified</button><button className="btn btn-ghost btn-sm" onClick={() => verify.mutate('rejected')}>Reject</button></div></div>}
        <h3 style={{ margin: 0 }}>Payments</h3>
        {pays.isLoading ? <TableSkeleton rows={3} cols={2} /> : pays.data?.length ? pays.data.map((p: any) => <div className="row between" key={p.id}><span>{fmtDate(p.created_at)} · {p.payment_type === 'tenant_subscription' ? 'Access' : 'Listing'}</span><span>{ghs(p.amount)} <Badge tone={statusTone(p.status)}>{p.status}</Badge></span></div>) : <p className="muted">No payments.</p>}</div>
    </Modal>)
}

/* ---------------- Properties / approvals ---------------- */
function PropertiesPage({ approvals }: { approvals?: boolean }) {
  const qc = useQueryClient(); const toast = useToast(); const [status, setStatus] = useState(approvals ? 'pending_approval' : ''); const [search, setSearch] = useState(''); const [page, setPage] = useState(0)
  const [act, setAct] = useState<{ id: string; decision: string; title: string } | null>(null); const [note, setNote] = useState('')
  const q = useQuery({ queryKey: ['admin-props', status, search, page], queryFn: async () => {
    let b = supabase.from('properties').select('id,title,property_type,city,region,monthly_rent,listing_status,availability_status,listing_paid,landlord_id,created_at,expires_at,is_seed,profiles:landlord_id(full_name,email),property_images(count)', { count: 'exact' }).order('created_at', { ascending: false }).range(page * 20, page * 20 + 19)
    if (status) b = b.eq('listing_status', status); if (search.trim()) b = b.ilike('title', `%${search.replace(/[%,()*]/g, ' ').trim()}%`)
    const { data, count, error } = await b; if (error) throw error; return { rows: data ?? [], count: count ?? 0 }
  } })
  const run = useMutation({ mutationFn: (v: { id: string; decision: string; note?: string }) => rpc('admin_review_property', { p_id: v.id, p_decision: v.decision, p_note: v.note ?? null }),
    onSuccess: () => { toast('Saved to Supabase.', 'ok'); setAct(null); setNote(''); qc.invalidateQueries({ queryKey: ['admin-props'] }); qc.invalidateQueries({ queryKey: ['admin-kpis'] }); qc.invalidateQueries({ queryKey: ['admin-website-snapshot'] }); qc.invalidateQueries({ queryKey: ['properties'] }); qc.invalidateQueries({ queryKey: ['property'] }) }, onError: rpcErr(toast) })
  const needsNote = (d: string) => ['reject', 'request_changes', 'remove'].includes(d)
  const go = (id: string, decision: string, title: string) => (needsNote(decision) ? setAct({ id, decision, title }) : run.mutate({ id, decision }))
  return (<>
    <div className="toolbar"><input className="input" placeholder="Search title" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0) }} aria-label="Search properties" />
      {!approvals && <select className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0) }} aria-label="Status"><option value="">All statuses</option>{Object.entries(LISTING_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</div>
    {q.isLoading ? <TableSkeleton rows={5} cols={6} /> : !q.data?.rows.length ? <Empty title={approvals ? 'Nothing is waiting for approval' : 'No properties found'} /> : (<>
      <div className="table-wrap"><table className="tbl"><thead><tr><th>Property</th><th>Landlord</th><th>Rent</th><th>Status</th><th>Photos</th><th /></tr></thead><tbody>
        {q.data.rows.map((p: any) => (<tr key={p.id}><td><b>{p.title}</b><div className="small muted">{typeLabel(p.property_type)} · {p.city}, {p.region}{p.is_seed && ' · sample'}</div></td><td className="small">{p.profiles?.full_name}<div className="muted">{p.profiles?.email}</div></td><td>{ghs(p.monthly_rent)}</td>
          <td><Badge tone={statusTone(p.listing_status)}>{LISTING_STATUS_LABEL[p.listing_status]}</Badge>{!p.listing_paid && <div className="small muted">unpaid</div>}</td><td>{p.property_images?.[0]?.count ?? 0}</td>
          <td><div className="row"><Link className="btn btn-ghost btn-sm" to={`/properties/${p.id}`}>Review</Link>
            {['pending_approval', 'changes_requested', 'rejected'].includes(p.listing_status) && p.listing_paid && <button className="btn btn-primary btn-sm" disabled={run.isPending} onClick={() => go(p.id, 'approve', p.title)}>Approve</button>}
            {p.listing_status === 'pending_approval' && <><button className="btn btn-ghost btn-sm" disabled={run.isPending} onClick={() => go(p.id, 'request_changes', p.title)}>Request changes</button><button className="btn btn-danger btn-sm" disabled={run.isPending} onClick={() => go(p.id, 'reject', p.title)}>Reject</button></>}
            {p.listing_status === 'published' && <><button className="btn btn-ghost btn-sm" disabled={run.isPending} onClick={() => go(p.id, 'mark_unavailable', p.title)}>Mark unavailable</button><button className="btn btn-danger btn-sm" disabled={run.isPending} onClick={() => go(p.id, 'remove', p.title)}>Remove</button></>}</div></td></tr>))}</tbody></table></div>
      <Pager page={page} setPage={setPage} total={q.data.count} size={20} /></>)}
    <Modal open={!!act} onClose={() => setAct(null)} title={act ? `${act.decision.replace('_', ' ')}: ${act.title}` : ''}>
      <div className="field"><label htmlFor="an">Note to the landlord</label><textarea id="an" className="input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <button className="btn btn-primary btn-block" disabled={run.isPending || note.trim().length < 3} onClick={() => act && run.mutate({ id: act.id, decision: act.decision, note })}>Confirm</button>
    </Modal>
  </>)
}

/* ---------------- Payments ---------------- */
function PaymentsPage() {
  const [type, setType] = useState(''); const [status, setStatus] = useState(''); const [ref, setRef] = useState(''); const [page, setPage] = useState(0)
  const q = useQuery({ queryKey: ['admin-pay', type, status, ref, page], queryFn: async () => {
    let b = supabase.from('payments').select('*, profiles:user_id(full_name,email,role)', { count: 'exact' }).order('created_at', { ascending: false }).range(page * 25, page * 25 + 24)
    if (type) b = b.eq('payment_type', type); if (status) b = b.eq('status', status); if (ref.trim()) b = b.ilike('reference', `%${ref.replace(/[%,()*]/g, '').trim()}%`)
    const { data, count, error } = await b; if (error) throw error; return { rows: data ?? [], count: count ?? 0 }
  } })
  const errs = useQuery({ queryKey: ['admin-pay-errors'], queryFn: async () => (await supabase.from('payment_errors').select('*').order('created_at', { ascending: false }).limit(15)).data ?? [] })
  const exportAll = async () => {
    let b = supabase.from('payments').select('reference,paystack_reference,payment_type,amount,currency,status,refund_status,created_at,verified_at,profiles:user_id(email)').order('created_at', { ascending: false }).limit(5000)
    if (type) b = b.eq('payment_type', type); if (status) b = b.eq('status', status)
    const { data } = await b; download('forrent-payments.csv', csv((data ?? []).map((r: any) => ({ ...r, amount_ghs: r.amount / 100, email: r.profiles?.email, profiles: undefined }))))
  }
  const total = (q.data?.rows ?? []).filter((r: any) => r.status === 'successful').reduce((n: number, r: any) => n + r.amount, 0)
  return (<>
    <div className="toolbar"><input className="input" placeholder="Search reference" value={ref} onChange={(e) => { setRef(e.target.value); setPage(0) }} aria-label="Reference" />
      <select className="input" value={type} onChange={(e) => { setType(e.target.value); setPage(0) }} aria-label="Type"><option value="">All types</option><option value="tenant_subscription">Tenant payments</option><option value="property_listing">Landlord payments</option></select>
      <select className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0) }} aria-label="Status"><option value="">All statuses</option>{['pending', 'successful', 'failed', 'abandoned', 'refunded'].map((s) => <option key={s}>{s}</option>)}</select>
      <button className="btn btn-ghost btn-sm" onClick={exportAll}><Download size={14} />Export CSV</button></div>
    <p className="small muted">Payments can only become “successful” through server-side verification with Paystack. There is intentionally no manual override.</p>
    {q.isLoading ? <TableSkeleton rows={5} cols={7} /> : !q.data?.rows.length ? <Empty title="No payments match" /> : (<>
      <div className="table-wrap"><table className="tbl"><thead><tr><th>Date</th><th>User</th><th>Type</th><th>Amount</th><th>Status</th><th>Refund</th><th>Reference</th></tr></thead><tbody>
        {q.data.rows.map((p: any) => <tr key={p.id}><td>{fmtDateTime(p.created_at)}</td><td className="small">{p.profiles?.full_name}<div className="muted">{p.profiles?.email}</div></td><td>{p.payment_type === 'tenant_subscription' ? 'Tenant' : 'Landlord'}</td><td>{ghs(p.amount)}</td><td><Badge tone={statusTone(p.status)}>{p.status}</Badge></td><td>{p.refund_status}</td><td className="small">{p.reference}</td></tr>)}</tbody></table></div>
      <div className="row between"><span className="small muted">Successful on this page: {ghs(total)}</span><Pager page={page} setPage={setPage} total={q.data.count} size={25} /></div></>)}
    <h3>Recent processing issues</h3>
    {errs.data?.length ? <div className="table-wrap"><table className="tbl"><thead><tr><th>When</th><th>Stage</th><th>Reference</th><th>Message</th></tr></thead><tbody>{errs.data.map((e: any) => <tr key={e.id}><td>{fmtDateTime(e.created_at)}</td><td>{e.stage}</td><td className="small">{e.reference}</td><td>{e.message}</td></tr>)}</tbody></table></div> : <p className="muted">No issues recorded.</p>}
  </>)
}

/* ---------------- Reports ---------------- */
function ReportsPage() {
  const qc = useQueryClient(); const toast = useToast(); const [filter, setFilter] = useState('open'); const [notes, setNotes] = useState<Record<string, string>>({})
  const q = useQuery({ queryKey: ['admin-reports', filter], queryFn: async () => { let b = supabase.from('property_reports').select('*, properties(id,title), profiles:reporter_id(email)').order('created_at', { ascending: false }); if (filter) b = b.eq('status', filter); return (await b).data ?? [] } })
  const m = useMutation({ mutationFn: (v: { id: string; status: string }) => rpc('admin_resolve_report', { p_id: v.id, p_status: v.status, p_note: notes[v.id] ?? null }), onSuccess: () => { toast('Report updated.', 'ok'); qc.invalidateQueries({ queryKey: ['admin-reports'] }); qc.invalidateQueries({ queryKey: ['admin-kpis'] }); qc.invalidateQueries({ queryKey: ['admin-website-snapshot'] }) }, onError: rpcErr(toast) })
  return (<>
    <div className="toolbar"><select className="input" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter"><option value="open">Open</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option><option value="">All</option></select></div>
    {q.isLoading ? <TableSkeleton rows={4} cols={3} /> : !q.data?.length ? <Empty title="No reports" /> : <div className="stack">{q.data.map((r: any) => (
      <div className="card flat" key={r.id}><div className="row between"><div><b>{r.properties?.title ?? 'Removed property'}</b> <Badge tone={statusTone(r.status)}>{r.status}</Badge></div>{r.properties && <Link className="btn btn-ghost btn-sm" to={`/properties/${r.properties.id}`}>Open listing</Link>}</div>
        <p style={{ margin: '.5rem 0' }}><b>{(r.reason ?? 'report').replaceAll('_', ' ')}</b>{r.description && `: ${r.description}`}</p><p className="small muted">Reported by {r.profiles?.email} on {fmtDateTime(r.created_at)}</p>
        {['open', 'reviewing'].includes(r.status) && <div className="row"><input className="input" style={{ flex: 1, minWidth: 180 }} placeholder="Admin note (optional)" aria-label="Admin note" value={notes[r.id] ?? ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} /><button className="btn btn-ghost btn-sm" onClick={() => m.mutate({ id: r.id, status: 'reviewing' })}>Reviewing</button><button className="btn btn-primary btn-sm" onClick={() => m.mutate({ id: r.id, status: 'resolved' })}>Resolve</button><button className="btn btn-ghost btn-sm" onClick={() => m.mutate({ id: r.id, status: 'dismissed' })}>Dismiss</button></div>}</div>))}</div>}
  </>)
}

/* ---------------- Announcements + contact messages ---------------- */
function Announcements() {
  const toast = useToast(); const qc = useQueryClient(); const [t, setT] = useState(''); const [m, setM] = useState(''); const [aud, setAud] = useState('all')
  const send = useMutation({ mutationFn: () => rpc('admin_broadcast', { p_title: t, p_message: m, p_audience: aud }), onSuccess: (n) => { toast(`Sent to ${n} users.`, 'ok'); setT(''); setM('') }, onError: rpcErr(toast) })
  const msgs = useQuery({ queryKey: ['admin-contact'], queryFn: async () => (await supabase.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(50)).data ?? [] })
  const handled = async (id: string) => {
    const { error } = await supabase.from('contact_messages').update({ status: 'handled' }).eq('id', id)
    if (error) { toast(error.message, 'bad'); return }
    toast('Message marked handled.', 'ok')
    qc.invalidateQueries({ queryKey: ['admin-contact'] })
    qc.invalidateQueries({ queryKey: ['admin-website-snapshot'] })
  }
  return (<div className="grid g2" style={{ alignItems: 'start' }}>
    <div className="card"><h3>Send an announcement</h3>
      <div className="field"><label htmlFor="at">Audience</label><select id="at" className="input" value={aud} onChange={(e) => setAud(e.target.value)}><option value="all">Everyone</option><option value="tenant">Tenants</option><option value="landlord">Landlords</option></select></div>
      <div className="field"><label htmlFor="atl">Title</label><input id="atl" className="input" value={t} onChange={(e) => setT(e.target.value)} maxLength={100} /></div>
      <div className="field"><label htmlFor="am">Message</label><textarea id="am" className="input" value={m} onChange={(e) => setM(e.target.value)} maxLength={500} /></div>
      <button className="btn btn-primary" disabled={send.isPending || !t.trim() || !m.trim()} onClick={() => confirm('Send this to the selected users?') && send.mutate()}>Send announcement</button></div>
    <div className="stack"><h3 style={{ margin: 0 }}>Contact form messages</h3>{msgs.data?.length ? msgs.data.map((c: any) => <div className="card flat" key={c.id}><div className="row between"><b>{c.name}</b><Badge tone={c.status === 'new' ? 'warn' : 'ok'}>{c.status}</Badge></div><div className="small muted"><a href={`mailto:${c.email}`}>{c.email}</a> · {fmtDateTime(c.created_at)}</div>{c.subject && <b className="small">{c.subject}</b>}<p style={{ margin: '.3rem 0' }}>{c.message}</p>{c.status === 'new' && <button className="btn btn-ghost btn-sm" onClick={() => handled(c.id)}>Mark handled</button>}</div>) : <p className="muted">No messages.</p>}</div>
  </div>)
}

/* ---------------- Content management ---------------- */
function ContentPage() {
  const toast = useToast(); const qc = useQueryClient()
  const faq = useQuery({ queryKey: ['content', 'faq'], queryFn: async () => ((await supabase.from('site_content').select('content').eq('content_key', 'faq').maybeSingle()).data?.content ?? null) as any[] | null })
  const about = useQuery({ queryKey: ['content', 'about'], queryFn: async () => ((await supabase.from('site_content').select('content').eq('content_key', 'about').maybeSingle()).data?.content ?? null) as any })
  const [items, setItems] = useState<{ q: string; a: string }[] | null>(null); const [body, setBody] = useState<string | null>(null)
  const list = items ?? faq.data ?? []
  const save = useMutation({ mutationFn: async (v: { key: string; content: any }) => rpc('admin_upsert_content', { p_key: v.key, p_content: v.content }), onSuccess: () => { toast('Saved.', 'ok'); qc.invalidateQueries({ queryKey: ['content'] }) }, onError: rpcErr(toast) })
  return (<div className="grid g2" style={{ alignItems: 'start' }}>
    <div className="card"><h3>About page text</h3><textarea className="input" style={{ minHeight: 180 }} aria-label="About text" value={body ?? about.data?.body ?? ''} onChange={(e) => setBody(e.target.value)} /><button className="btn btn-primary" style={{ marginTop: '.8rem' }} onClick={() => save.mutate({ key: 'about', content: { body: body ?? about.data?.body ?? '' } })}>Save about text</button></div>
    <div className="card"><h3>FAQ</h3><p className="small muted">If you add entries here they replace the built-in FAQ.</p>
      {list.map((f, i) => <div key={i} className="stack" style={{ marginBottom: '1rem' }}><input className="input" aria-label="Question" placeholder="Question" value={f.q} onChange={(e) => setItems(list.map((x, n) => (n === i ? { ...x, q: e.target.value } : x)))} /><textarea className="input" aria-label="Answer" placeholder="Answer" value={f.a} onChange={(e) => setItems(list.map((x, n) => (n === i ? { ...x, a: e.target.value } : x)))} /><button className="btn btn-ghost btn-sm" onClick={() => setItems(list.filter((_, n) => n !== i))}>Remove</button></div>)}
      <div className="row"><button className="btn btn-ghost btn-sm" onClick={() => setItems([...list, { q: '', a: '' }])}>Add question</button><button className="btn btn-primary btn-sm" onClick={() => save.mutate({ key: 'faq', content: list.filter((f) => f.q.trim() && f.a.trim()) })}>Save FAQ</button></div></div>
  </div>)
}

/* ---------------- System settings ---------------- */
function SettingsPage() {
  const toast = useToast(); const qc = useQueryClient()
  const q = useQuery({ queryKey: ['settings'], queryFn: async () => { const { data } = await supabase.from('platform_settings').select('setting_key, setting_value'); const m: Record<string, any> = {}; data?.forEach((r) => (m[r.setting_key] = r.setting_value)); return m } })
  const [v, setV] = useState<Record<string, string>>({})
  if (q.isLoading) return <TableSkeleton rows={6} cols={2} />
  const get = (k: string, scale = 1) => v[k] ?? String((q.data?.[k] ?? '') === '' ? '' : Number(q.data?.[k]) / scale)
  const get2 = (k: string) => v[k] ?? String(q.data?.[k] ?? '')
  const save = async (key: string, value: any) => {
    if (typeof value === 'number' && (!Number.isFinite(value) || value <= 0)) {
      toast('Enter a valid positive value.', 'bad')
      return
    }
    try {
      await rpc('admin_update_setting', { p_key: key, p_value: value })
      toast('Setting saved to Supabase.', 'ok')
      qc.invalidateQueries({ queryKey: ['settings'] })
      qc.invalidateQueries({ queryKey: ['admin-kpis'] })
    } catch (e) {
      toast(errMsg(e), 'bad')
    }
  }
  const money = (k: string, label: string) => <div className="field" key={k}><label htmlFor={k}>{label} (GH₵)</label><div className="row"><input id={k} className="input" type="number" min={1} step="0.01" style={{ maxWidth: 200 }} value={get(k, 100)} onChange={(e) => setV({ ...v, [k]: e.target.value })} /><button className="btn btn-primary btn-sm" onClick={() => save(k, Math.round(Number(get(k, 100)) * 100))}>Save</button></div></div>
  const num = (k: string, label: string) => <div className="field" key={k}><label htmlFor={k}>{label}</label><div className="row"><input id={k} className="input" type="number" min={1} style={{ maxWidth: 200 }} value={get2(k)} onChange={(e) => setV({ ...v, [k]: e.target.value })} /><button className="btn btn-primary btn-sm" onClick={() => save(k, Number(get2(k)))}>Save</button></div></div>
  const txt = (k: string, label: string) => <div className="field" key={k}><label htmlFor={k}>{label}</label><div className="row"><input id={k} className="input" style={{ maxWidth: 320 }} value={get2(k)} onChange={(e) => setV({ ...v, [k]: e.target.value })} /><button className="btn btn-primary btn-sm" onClick={() => save(k, get2(k))}>Save</button></div></div>
  return (<div className="card" style={{ maxWidth: 640 }}>
    <p className="alert">Fee changes apply to new payments only. The amount is always calculated on the server from these values, in integer pesewas.</p>
    {money('tenant_fee_pesewas', 'Tenant search access fee')}{money('landlord_fee_pesewas', 'Landlord listing fee')}{num('subscription_days', 'Search access duration (days)')}{num('listing_days', 'Listing duration (days)')}{txt('support_email', 'Support email')}{txt('support_phone', 'Support phone')}
  </div>)
}

/* ---------------- Audit logs ---------------- */
function AuditPage() {
  const [page, setPage] = useState(0)
  const q = useQuery({ queryKey: ['audit', page], queryFn: async () => { const { data, count } = await supabase.from('admin_audit_logs').select('*, profiles:admin_id(email)', { count: 'exact' }).order('created_at', { ascending: false }).range(page * 25, page * 25 + 24); return { rows: data ?? [], count: count ?? 0 } } })
  if (q.isLoading) return <TableSkeleton rows={6} cols={5} />
  if (!q.data?.rows.length) return <Empty title="No admin actions recorded yet" />
  return (<><div className="table-wrap"><table className="tbl"><thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Target</th><th>Details</th></tr></thead><tbody>
    {q.data.rows.map((l: any) => <tr key={l.id}><td>{fmtDateTime(l.created_at)}</td><td>{l.profiles?.email ?? '–'}</td><td><b>{l.action}</b></td><td className="small">{l.target_type}<div className="muted">{l.target_id}</div></td><td className="small">{JSON.stringify(l.details)}</td></tr>)}</tbody></table></div>
    <Pager page={page} setPage={setPage} total={q.data.count} size={25} /></>)
}

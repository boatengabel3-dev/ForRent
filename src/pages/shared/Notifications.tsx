import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BellRing, BellOff, CheckCheck, Compass, Wallet } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../lib/hooks'
import { usePushNotifications } from '../../lib/usePushNotifications'
import { Empty, TableSkeleton } from '../../components/Common'
import { fmtDateTime } from '../../lib/format'
import { TOUR_ANCHORS } from '../../features/tour/anchors'

export default function Notifications() {
  const { profile } = useAuth()
  const q = useNotifications()
  const qc = useQueryClient()
  const push = usePushNotifications()
  const [pushFeedback, setPushFeedback] = useState('')
  const [filter, setFilter] = useState<'all' | 'unread'>('all')

  const mark = useMutation({
    mutationFn: async (id?: string) => {
      let u = supabase.from('notifications').update({ is_read: true }).eq('user_id', profile!.id)
      u = id ? u.eq('id', id) : u.eq('is_read', false)
      await u
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const handleEnablePush = async () => {
    setPushFeedback('')
    const res = await push.enable()
    if (!res.ok || !res.message) setPushFeedback(res.message)
    else setPushFeedback(res.message)
  }

  const handleDisablePush = async () => {
    setPushFeedback('')
    await push.disable()
    setPushFeedback('Push alerts turned off for this device.')
  }

  const handleTestPush = async () => {
    setPushFeedback('')
    const sent = await push.sendTestAlert()
    if (!sent) {
      setPushFeedback('Allow notifications first to preview an alert on this device.')
    }
  }

  const list = (q.data ?? []) as any[]
  const unreadCount = list.filter((n) => !n.is_read).length
  const visible = filter === 'unread' ? list.filter((n) => !n.is_read) : list

  return (
    <div className="stack">
      <div className="stack" data-tour={TOUR_ANCHORS.NOTIFICATIONS_MAIN}>
        <div className="card flat stack" style={{ gap: '.75rem' }}>
          <div className="row between" style={{ gap: '1rem', flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: '.75rem' }}>
              {push.inAppActive ? (
                <BellRing size={20} color="#E5BA58" />
              ) : (
                <BellOff size={20} color="#6E6A61" />
              )}
              <div>
                <div className="row" style={{ gap: '.5rem' }}>
                  <strong>Automatic Real-Time Alerts</strong>
                  <span className={`badge ${push.inAppActive ? 'ok' : ''}`}>
                    {push.inAppActive ? 'Auto-On' : 'Paused'}
                  </span>
                </div>
                <p className="small muted" style={{ margin: '.15rem 0 0' }}>
                  {push.optedOut
                    ? 'Alerts are paused on this device. Turn them back on to receive instant updates.'
                    : push.permission === 'granted'
                      ? 'Automatically enabled for live inquiries, bookings, and listing updates (in-app & device push).'
                      : push.permission === 'denied'
                        ? 'Live in-app alerts are active. Allow notifications in your browser settings for background device popups.'
                        : 'Live in-app alerts are active automatically for all users. Allow browser alerts to receive background device notifications.'}
                </p>
              </div>
            </div>
            <div className="row">
              {push.inAppActive ? (
                <>
                  {push.supported && push.permission !== 'granted' && (
                    <button type="button" className="btn btn-gold btn-sm" onClick={handleEnablePush} disabled={push.busy}>
                      {push.busy ? 'Enabling…' : 'Allow device popups'}
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleTestPush} disabled={push.busy}>
                    Test alert
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleDisablePush} disabled={push.busy}>
                    Turn off
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={handleEnablePush} disabled={push.busy}>
                  {push.busy ? 'Enabling…' : 'Enable alerts'}
                </button>
              )}
            </div>
          </div>
          {pushFeedback && (
            <p className="small muted" style={{ margin: 0 }}>
              {pushFeedback}
            </p>
          )}
        </div>

        <div className="row between" style={{ gap: '.75rem', flexWrap: 'wrap' }}>
          <div className="segmented-tabs" role="group" aria-label="Filter notifications">
            <button
              type="button"
              className={`seg-tab${filter === 'all' ? ' active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All ({list.length})
            </button>
            <button
              type="button"
              className={`seg-tab${filter === 'unread' ? ' active' : ''}`}
              onClick={() => setFilter('unread')}
            >
              Unread ({unreadCount})
            </button>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={unreadCount === 0 || mark.isPending}
            onClick={() => mark.mutate(undefined)}
          >
            <CheckCheck size={15} />
            Mark all as read
          </button>
        </div>
      </div>

      {q.isLoading ? (
        <TableSkeleton rows={4} cols={2} />
      ) : visible.length ? (
        <div className="notif-list">
          {visible.map((n) => (
            <div key={n.id} className={`notif${n.is_read ? '' : ' unread'}`}>
              <div className="grow">
                <div className="row" style={{ gap: '.5rem' }}>
                  <strong>{n.title}</strong>
                  {!n.is_read && <span className="notif-new-tag">New</span>}
                </div>
                <p style={{ margin: '.25rem 0 .3rem' }}>{n.message}</p>
                <span className="small muted">{fmtDateTime(n.created_at)}</span>
              </div>
              {!n.is_read && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => mark.mutate(n.id)}
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <Empty title={filter === 'unread' ? 'You are all caught up' : 'No notifications yet'}>
          <p>
            {filter === 'unread'
              ? 'No unread alerts right now.'
              : 'Payment receipts, listing approvals, and tenant inquiries will appear here.'}
          </p>
          <div className="row" style={{ justifyContent: 'center' }}>
            {filter === 'unread' ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFilter('all')}>
                View all notifications
              </button>
            ) : (
              <>
                <Link to="/explore" className="btn btn-primary btn-sm">
                  <Compass size={15} /> Explore homes
                </Link>
                <Link to="/payments" className="btn btn-ghost btn-sm">
                  <Wallet size={15} /> Payment history
                </Link>
              </>
            )}
          </div>
        </Empty>
      )}
    </div>
  )
}

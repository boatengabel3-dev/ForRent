import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BellRing, BellOff } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../lib/hooks'
import { usePushNotifications } from '../../lib/usePushNotifications'
import { Empty, TableSkeleton } from '../../components/Common'
import { fmtDateTime } from '../../lib/format'

export default function Notifications() {
  const { profile } = useAuth()
  const q = useNotifications()
  const qc = useQueryClient()
  const push = usePushNotifications()
  const [pushFeedback, setPushFeedback] = useState('')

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

  if (q.isLoading) return <TableSkeleton rows={4} cols={2} />
  const list = q.data ?? []

  return (
    <div className="stack">
      {push.supported && (
        <div className="card flat stack" style={{ gap: '.75rem' }}>
          <div className="row between" style={{ gap: '1rem', flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: '.75rem' }}>
              {push.permission === 'granted' ? (
                <BellRing size={20} color="#123C32" />
              ) : (
                <BellOff size={20} color="#6E6A61" />
              )}
              <div>
                <strong>Device Push Alerts</strong>
                <p className="small muted" style={{ margin: 0 }}>
                  {push.permission === 'granted'
                    ? 'Enabled for new rental inquiries and listing status updates.'
                    : push.permission === 'denied'
                      ? 'Notifications are blocked in your browser settings.'
                      : 'Get notified about new rental inquiries and listing updates even when the app is closed.'}
                </p>
              </div>
            </div>
            <div className="row">
              {push.permission === 'granted' ? (
                <>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={handleTestPush} disabled={push.busy}>
                    Test alert
                  </button>
                  {push.subscribed && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={handleDisablePush} disabled={push.busy}>
                      Turn off
                    </button>
                  )}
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
      )}

      <div className="row between">
        <p className="muted" style={{ margin: 0 }}>
          {list.filter((n: any) => !n.is_read).length} unread
        </p>
        <button className="btn btn-ghost btn-sm" onClick={() => mark.mutate(undefined)}>
          Mark all as read
        </button>
      </div>
      {list.length ? (
        list.map((n: any) => (
          <div key={n.id} className={`notif${n.is_read ? '' : ' unread'}`}>
            <div className="grow">
              <strong>{n.title}</strong>
              <p style={{ margin: '.2rem 0 0' }}>{n.message}</p>
              <span className="small muted">{fmtDateTime(n.created_at)}</span>
            </div>
            {!n.is_read && (
              <button className="btn btn-ghost btn-sm" onClick={() => mark.mutate(n.id)}>
                Mark read
              </button>
            )}
          </div>
        ))
      ) : (
        <Empty title="No notifications yet">
          <p>Payment, listing and message updates will show here.</p>
        </Empty>
      )}
    </div>
  )
}


import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../lib/hooks'
import { Empty, TableSkeleton } from '../../components/Common'
import { fmtDateTime } from '../../lib/format'

export default function Notifications() {
  const { profile } = useAuth(); const q = useNotifications(); const qc = useQueryClient()
  const mark = useMutation({
    mutationFn: async (id?: string) => { let u = supabase.from('notifications').update({ is_read: true }).eq('user_id', profile!.id); u = id ? u.eq('id', id) : u.eq('is_read', false); await u },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  })
  if (q.isLoading) return <TableSkeleton rows={4} cols={2} />
  const list = q.data ?? []
  return (
    <div className="stack">
      <div className="row between"><p className="muted" style={{ margin: 0 }}>{list.filter((n: any) => !n.is_read).length} unread</p><button className="btn btn-ghost btn-sm" onClick={() => mark.mutate(undefined)}>Mark all as read</button></div>
      {list.length ? list.map((n: any) => (
        <div key={n.id} className={`notif${n.is_read ? '' : ' unread'}`}><div className="grow"><strong>{n.title}</strong><p style={{ margin: '.2rem 0 0' }}>{n.message}</p><span className="small muted">{fmtDateTime(n.created_at)}</span></div>
          {!n.is_read && <button className="btn btn-ghost btn-sm" onClick={() => mark.mutate(n.id)}>Mark read</button>}</div>
      )) : <Empty title="No notifications yet"><p>Payment, listing and message updates will show here.</p></Empty>}
    </div>
  )
}

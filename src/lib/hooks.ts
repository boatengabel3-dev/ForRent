import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isConfigured, supabase } from './supabase'
import { useAuth } from '../context/AuthContext'
import { dispatchServiceWorkerNotification } from './usePushNotifications'

/** Active paid website access pass for the signed-in user. */
export function useSubscription() {
  const { profile } = useAuth()
  return useQuery({
    queryKey: ['subscription', profile?.id],
    enabled: isConfigured && Boolean(profile?.id) && profile?.role !== 'admin',
    queryFn: async () => {
      const { data } = await supabase.from('tenant_subscriptions').select('*').eq('tenant_id', profile!.id).eq('status', 'active').gt('expires_at', new Date().toISOString()).order('expires_at', { ascending: false }).limit(1).maybeSingle()
      return (data ?? null) as { expires_at: string; starts_at: string } | null
    },
  })
}

/** Whether the viewer can access the website: active paid access pass, or admin. */
export function useEntitled() {
  const { profile } = useAuth()
  const sub = useSubscription()
  return { entitled: profile?.role === 'admin' || Boolean(sub.data), loading: sub.isLoading, subscription: sub.data ?? null }
}

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    enabled: isConfigured,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from('platform_settings').select('setting_key, setting_value')
      const m: Record<string, any> = {}
      data?.forEach((r) => (m[r.setting_key] = r.setting_value))
      return m
    },
  })
}

export function useSavedIds() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['saved-ids', profile?.id], enabled: isConfigured && profile?.role === 'tenant',
    queryFn: async () => ((await supabase.from('saved_properties').select('property_id').eq('tenant_id', profile!.id)).data ?? []).map((r) => r.property_id as string),
  })
  const toggle = useMutation({
    mutationFn: async (id: string) => {
      const has = q.data?.includes(id)
      const res = has
        ? await supabase.from('saved_properties').delete().eq('tenant_id', profile!.id).eq('property_id', id)
        : await supabase.from('saved_properties').insert({ tenant_id: profile!.id, property_id: id })
      if (res.error) throw res.error
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['saved-ids'] }); qc.invalidateQueries({ queryKey: ['saved-list'] }) },
  })
  return { ids: q.data ?? [], toggle }
}

let notifChannelSeq = 0
const notifChannelRegistry = new Map<
  string,
  {
    refs: number
    channel: ReturnType<typeof supabase.channel> | null
    cleanupTimer?: ReturnType<typeof setTimeout>
  }
>()

export function useNotifications() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['notifications', profile?.id], enabled: isConfigured && Boolean(profile),
    queryFn: async () => (await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100)).data ?? [],
  })
  // Supabase Realtime: share one ref-counted channel per user so multiple consumers
  // (Navbar + Notifications page) and React StrictMode never re-register .on() after subscribe().
  useEffect(() => {
    const userId = profile?.id
    if (!isConfigured || !userId) return

    let entry = notifChannelRegistry.get(userId)
    if (!entry) {
      entry = { refs: 0, channel: null }
      notifChannelRegistry.set(userId, entry)
    }

    if (entry.cleanupTimer) {
      clearTimeout(entry.cleanupTimer)
      entry.cleanupTimer = undefined
    }

    entry.refs += 1

    if (!entry.channel) {
      const channelName = `notif-${userId}-${++notifChannelSeq}`
      entry.channel = supabase
        .channel(channelName)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
          (payload) => {
            qc.invalidateQueries({ queryKey: ['notifications'] })
            const row = payload.new as { id?: string; title?: string; message?: string; type?: string } | undefined
            if (row?.title && typeof document !== 'undefined' && document.visibilityState === 'hidden') {
              dispatchServiceWorkerNotification({
                id: row.id,
                title: row.title,
                message: row.message || '',
                type: row.type,
              })
            }
          }
        )
        .subscribe()
    }

    return () => {
      const current = notifChannelRegistry.get(userId)
      if (!current) return
      current.refs = Math.max(0, current.refs - 1)
      if (current.refs === 0 && !current.cleanupTimer) {
        current.cleanupTimer = setTimeout(() => {
          const latest = notifChannelRegistry.get(userId)
          if (!latest || latest.refs > 0) return
          if (latest.channel) {
            void supabase.removeChannel(latest.channel)
            latest.channel = null
          }
          notifChannelRegistry.delete(userId)
        }, 120)
      }
    }
  }, [profile?.id, qc])
  return q
}

export function useSiteContent<T>(key: string, fallback: T) {
  const q = useQuery({
    queryKey: ['content', key],
    enabled: isConfigured,
    staleTime: 60_000,
    queryFn: async () => ((await supabase.from('site_content').select('content').eq('content_key', key).maybeSingle()).data?.content ?? null) as T | null,
  })
  return (q.data ?? fallback) as T
}

export function errMsg(e: unknown) { return e instanceof Error ? e.message : (e as any)?.message ?? 'Something went wrong' }

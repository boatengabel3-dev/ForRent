import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isConfigured, supabase } from './supabase'
import { useAuth } from '../context/AuthContext'
import { dispatchServiceWorkerNotification } from './usePushNotifications'
import type { PropertyCardData } from './types'

export const DEMO_PASS_KEY = 'forrent_demo_pass_v1'

/** Active paid website access pass for the signed-in user. */
export function useSubscription() {
  const { profile } = useAuth()
  return useQuery({
    queryKey: ['subscription', profile?.id, isConfigured],
    enabled: Boolean(profile?.id) && profile?.role !== 'admin',
    queryFn: async () => {
      if (!isConfigured) {
        try {
          if (window.localStorage.getItem(DEMO_PASS_KEY) === '1') {
            const expiry = new Date(Date.now() + 30 * 86_400_000).toISOString()
            return { starts_at: new Date().toISOString(), expires_at: expiry }
          }
        } catch {
          // ignore
        }
        return null
      }
      const { data } = await supabase
        .from('tenant_subscriptions')
        .select('*')
        .eq('tenant_id', profile!.id)
        .eq('status', 'active')
        .gt('expires_at', new Date().toISOString())
        .order('expires_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      return (data ?? null) as { expires_at: string; starts_at: string } | null
    },
  })
}

/** Whether the user has unlocked landlord contacts, exact locations & viewing bookings. */
export function useEntitled() {
  const { profile } = useAuth()
  const sub = useSubscription()
  return {
    entitled: profile?.role === 'admin' || Boolean(sub.data),
    loading: sub.isLoading,
    subscription: sub.data ?? null,
  }
}

export function buildPropertyPayUrl(propertyId: string, intent: 'book' | 'contact' | 'location' = 'book') {
  const sp = new URLSearchParams()
  sp.set('property', propertyId)
  sp.set('intent', intent)
  return `/pay?${sp.toString()}`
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function localSavedKey(userId: string) {
  return `forrent_saved_ids:${userId}`
}

function localSavedSnapKey(userId: string) {
  return `forrent_saved_snapshots:${userId}`
}

export function readLocalSavedIds(userId?: string | null): string[] {
  if (!userId || typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(localSavedKey(userId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : []
  } catch {
    return []
  }
}

export function readLocalSavedSnapshots(userId?: string | null): Record<string, PropertyCardData> {
  if (!userId || typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(localSavedSnapKey(userId))
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function writeLocalSavedIds(userId: string, ids: string[]) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(localSavedKey(userId), JSON.stringify(Array.from(new Set(ids))))
  } catch {
    // ignore storage quota errors
  }
}

function writeLocalSavedSnapshots(userId: string, map: Record<string, PropertyCardData>) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(localSavedSnapKey(userId), JSON.stringify(map))
  } catch {
    // ignore storage quota errors
  }
}

export type ToggleSavedInput = string | { id: string; item?: PropertyCardData }

export function useSavedIds() {
  const { profile } = useAuth()
  const qc = useQueryClient()
  const uid = profile?.id
  const canUseDb = Boolean(isConfigured && uid && profile?.role === 'tenant')

  const q = useQuery({
    queryKey: ['saved-ids', uid, profile?.role],
    enabled: Boolean(uid),
    queryFn: async () => {
      const localIds = readLocalSavedIds(uid)
      if (!canUseDb) return localIds
      const { data, error } = await supabase
        .from('saved_properties')
        .select('property_id')
        .eq('tenant_id', uid!)
      if (error) return localIds
      const dbIds = (data ?? []).map((r) => r.property_id as string)
      return Array.from(new Set([...dbIds, ...localIds]))
    },
  })

  const toggle = useMutation({
    mutationFn: async (input: ToggleSavedInput) => {
      if (!uid) throw new Error('Sign in to save properties.')
      const id = typeof input === 'string' ? input : input.id
      const item = typeof input === 'string' ? undefined : input.item
      const current = qc.getQueryData<string[]>(['saved-ids', uid, profile?.role]) ?? readLocalSavedIds(uid)
      const has = current.includes(id)
      const isUuid = UUID_RE.test(id)

      if (canUseDb && isUuid) {
        const res = has
          ? await supabase.from('saved_properties').delete().eq('tenant_id', uid).eq('property_id', id)
          : await supabase.from('saved_properties').insert({ tenant_id: uid, property_id: id })
        if (res.error) {
          // Keep local save resilient if DB insert hits RLS/FK edge case on preview listings
          console.warn('[ForRent] saved_properties sync fallback:', res.error.message)
        }
      }

      const localIds = readLocalSavedIds(uid)
      const nextLocal = has
        ? localIds.filter((entry) => entry !== id)
        : [id, ...localIds.filter((entry) => entry !== id)]
      writeLocalSavedIds(uid, nextLocal)

      const snaps = readLocalSavedSnapshots(uid)
      if (has) {
        delete snaps[id]
      } else if (item) {
        snaps[id] = item
      }
      writeLocalSavedSnapshots(uid, snaps)

      const nextAll = has
        ? current.filter((entry) => entry !== id)
        : [id, ...current.filter((entry) => entry !== id)]
      qc.setQueryData(['saved-ids', uid, profile?.role], nextAll)
      return !has
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['saved-ids'] })
      qc.invalidateQueries({ queryKey: ['saved-list'] })
    },
  })

  const clearAll = useMutation({
    mutationFn: async () => {
      if (!uid) return
      if (canUseDb) {
        await supabase.from('saved_properties').delete().eq('tenant_id', uid)
      }
      writeLocalSavedIds(uid, [])
      writeLocalSavedSnapshots(uid, {})
      qc.setQueryData(['saved-ids', uid, profile?.role], [])
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['saved-ids'] })
      qc.invalidateQueries({ queryKey: ['saved-list'] })
    },
  })

  return { ids: q.data ?? [], loading: q.isLoading, toggle, clearAll }
}

let notifChannelSeq = 0
const alertedNotifIds = new Set<string>()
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
            const dedupeKey = row?.id || `${row?.title || ''}:${row?.message || ''}`
            if (row?.title && dedupeKey && !alertedNotifIds.has(dedupeKey)) {
              alertedNotifIds.add(dedupeKey)
              const optedOut =
                typeof window !== 'undefined' &&
                window.localStorage.getItem(`forrent_alerts_opted_out:${userId}`) === '1'
              if (!optedOut) {
                window.dispatchEvent(
                  new CustomEvent('forrent:realtime-notification', {
                    detail: {
                      id: row.id,
                      title: row.title,
                      message: row.message || '',
                      type: row.type,
                    },
                  }),
                )
                void dispatchServiceWorkerNotification({
                  id: row.id,
                  title: row.title,
                  message: row.message || '',
                  type: row.type,
                })
              }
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

import { useCallback, useEffect, useState } from 'react'
import { isConfigured, supabase } from './supabase'
import { useAuth } from '../context/AuthContext'

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

function bufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return ''
  const bytes = new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function dispatchServiceWorkerNotification(payload: {
  id?: string
  title: string
  message: string
  type?: string
  url?: string
}) {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return false
  }
  if (Notification.permission !== 'granted') return false

  try {
    const reg = await navigator.serviceWorker.ready
    if (reg.active) {
      reg.active.postMessage({ type: 'SHOW_LOCAL_NOTIFICATION', payload })
      return true
    }
    await reg.showNotification(payload.title, {
      body: payload.message,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: payload.type ? `forrent-${payload.type}` : 'forrent-update',
      data: { url: payload.url || '/home', type: payload.type, id: payload.id },
    })
    return true
  } catch {
    return false
  }
}

function alertsOptOutKey(userId?: string | null) {
  return userId ? `forrent_alerts_opted_out:${userId}` : 'forrent_alerts_opted_out'
}

export function isAlertsOptedOut(userId?: string | null): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(alertsOptOutKey(userId)) === '1'
  } catch {
    return false
  }
}

export function setAlertsOptedOut(userId: string | null | undefined, optedOut: boolean) {
  if (typeof window === 'undefined') return
  try {
    if (optedOut) window.localStorage.setItem(alertsOptOutKey(userId), '1')
    else window.localStorage.removeItem(alertsOptOutKey(userId))
  } catch {
    // ignore storage errors
  }
}

export function usePushNotifications() {
  const { profile } = useAuth()
  const supported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window

  const [permission, setPermission] = useState<NotificationPermission>(
    supported ? Notification.permission : 'denied',
  )
  const [subscribed, setSubscribed] = useState(false)
  const [optedOut, setOptedOut] = useState(() => isAlertsOptedOut(profile?.id))
  const [busy, setBusy] = useState(false)

  const vapidPublicKey = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() || ''

  useEffect(() => {
    setOptedOut(isAlertsOptedOut(profile?.id))
  }, [profile?.id])

  const syncSubscriptionState = useCallback(async () => {
    if (!supported) return
    const currentPerm = Notification.permission
    setPermission(currentPerm)
    try {
      const reg = await navigator.serviceWorker.ready
      let sub = await reg.pushManager.getSubscription()
      if (!sub && currentPerm === 'granted' && vapidPublicKey && !isAlertsOptedOut(profile?.id)) {
        const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey)
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
        })
      }
      if (sub && isConfigured && profile && !isAlertsOptedOut(profile?.id)) {
        const p256dh = bufferToBase64Url(sub.getKey('p256dh'))
        const auth = bufferToBase64Url(sub.getKey('auth'))
        await supabase.from('push_subscriptions').upsert(
          {
            user_id: profile.id,
            endpoint: sub.endpoint,
            p256dh,
            auth,
            user_agent: navigator.userAgent.slice(0, 250),
          },
          { onConflict: 'endpoint' },
        )
      }
      setSubscribed(Boolean(sub) || (currentPerm === 'granted' && !isAlertsOptedOut(profile?.id)))
    } catch {
      setSubscribed(currentPerm === 'granted' && !isAlertsOptedOut(profile?.id))
    }
  }, [supported, vapidPublicKey, profile])

  useEffect(() => {
    void syncSubscriptionState()
  }, [syncSubscriptionState])

  const enable = useCallback(async () => {
    setAlertsOptedOut(profile?.id, false)
    setOptedOut(false)
    if (!supported) {
      return { ok: true, message: 'Live in-app alerts are active for your account.' }
    }
    setBusy(true)
    try {
      const result =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission()
      setPermission(result)
      if (result !== 'granted') {
        return {
          ok: false,
          message:
            result === 'denied'
              ? 'Browser push alerts are blocked in site settings, while live in-app alerts remain active.'
              : 'Device alert prompt was dismissed; live in-app alerts remain active.',
        }
      }

      const reg = await navigator.serviceWorker.ready
      let sub = await reg.pushManager.getSubscription()

      if (!sub && vapidPublicKey) {
        const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey)
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
        })
      }

      if (sub && isConfigured && profile) {
        const p256dh = bufferToBase64Url(sub.getKey('p256dh'))
        const auth = bufferToBase64Url(sub.getKey('auth'))
        await supabase.from('push_subscriptions').upsert(
          {
            user_id: profile.id,
            endpoint: sub.endpoint,
            p256dh,
            auth,
            user_agent: navigator.userAgent.slice(0, 250),
          },
          { onConflict: 'endpoint' },
        )
      }

      setSubscribed(true)
      return {
        ok: true,
        message: vapidPublicKey
          ? 'Automatic push and live in-app alerts are active.'
          : 'Live and background alerts enabled for your account.',
      }
    } catch (e: unknown) {
      return {
        ok: false,
        message: e instanceof Error ? e.message : 'Unable to enable device notifications.',
      }
    } finally {
      setBusy(false)
    }
  }, [supported, vapidPublicKey, profile])

  const disable = useCallback(async () => {
    setAlertsOptedOut(profile?.id, true)
    setOptedOut(true)
    if (!supported) {
      setSubscribed(false)
      return
    }
    setBusy(true)
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        if (isConfigured && profile) {
          await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        }
        await sub.unsubscribe()
      }
      setSubscribed(false)
    } finally {
      setBusy(false)
    }
  }, [supported, profile])

  const sendTestAlert = useCallback(async () => {
    window.dispatchEvent(
      new CustomEvent('forrent:realtime-notification', {
        detail: {
          id: `test-${Date.now()}`,
          title: 'ForRent Alerts Ready',
          message: 'Automatic real-time rental inquiries and listing updates are active.',
          type: profile?.role === 'landlord' ? 'inquiry' : 'inquiry_reply',
        },
      }),
    )
    const sent = await dispatchServiceWorkerNotification({
      title: 'ForRent Alerts Ready',
      message: 'You will receive alerts for new rental inquiries and listing updates.',
      type: profile?.role === 'landlord' ? 'inquiry' : 'inquiry_reply',
    })
    return sent || !optedOut
  }, [profile?.role, optedOut])

  return {
    supported,
    permission,
    subscribed,
    optedOut,
    inAppActive: !optedOut,
    busy,
    hasVapidKey: Boolean(vapidPublicKey),
    enable,
    disable,
    sendTestAlert,
  }
}

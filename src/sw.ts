import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching'
import { clientsClaim } from 'workbox-core'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'
import { CacheableResponsePlugin } from 'workbox-cacheable-response'

interface PrecacheManifestItem {
  url: string
  revision: string | null
}

interface SWNotificationAction {
  action: string
  title: string
}

interface SWNotificationOptions extends NotificationOptions {
  data?: { url?: string; type?: string; id?: string }
  actions?: SWNotificationAction[]
  renotify?: boolean
}

interface SWClient {
  url: string
  focused?: boolean
  focus: () => Promise<SWClient>
  navigate?: (url: string) => Promise<SWClient | null>
  postMessage: (message: unknown) => void
}

interface SWRegistration {
  showNotification: (title: string, options?: SWNotificationOptions) => Promise<void>
}

interface SWGlobalScope {
  __WB_MANIFEST: Array<string | PrecacheManifestItem>
  location: Location
  registration: SWRegistration
  clients: {
    matchAll: (options?: { type?: 'window' | 'worker' | 'sharedworker' | 'all'; includeUncontrolled?: boolean }) => Promise<SWClient[]>
    openWindow: (url: string) => Promise<SWClient | null>
  }
  skipWaiting: () => Promise<void>
  addEventListener: (type: string, listener: (event: any) => void) => void
}

declare global {
  interface Window {
    __WB_MANIFEST: Array<string | PrecacheManifestItem>
  }
}

const sw = self as unknown as SWGlobalScope

sw.skipWaiting()
clientsClaim()

const manifestEntries = self.__WB_MANIFEST
const validManifest = Array.isArray(manifestEntries) ? manifestEntries : []
cleanupOutdatedCaches()

// Always prefer live network HTML on navigation BEFORE precache route matching so mobile & PWA clients receive updates immediately
const navNetworkFirst = new NetworkFirst({
  cacheName: 'pages-cache',
  networkTimeoutSeconds: 4,
  fetchOptions: { cache: 'no-store' },
})

registerRoute(
  new NavigationRoute(
    async (options) => {
      try {
        const res = await navNetworkFirst.handle(options)
        if (res) return res
      } catch {
        // Fall back to precached index.html when offline
      }
      const cached = (await matchPrecache('/index.html')) || (await matchPrecache('index.html'))
      return cached || Response.error()
    },
    { denylist: [/^\/api\//, /^\/ws\b/] },
  ),
)

precacheAndRoute(validManifest, { directoryIndex: undefined })

sw.addEventListener('activate', (event: { waitUntil: (p: Promise<unknown>) => void }) => {
  event.waitUntil(caches.delete('pages-cache').catch(() => false))
})

// Cache Google Fonts stylesheets & font files
registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  }),
)

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  }),
)

// Cache Supabase public property photos
registerRoute(
  ({ url }) => /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/public\/.*/i.test(url.href),
  new StaleWhileRevalidate({
    cacheName: 'property-media-cache',
    plugins: [
      new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 14 }),
      new CacheableResponsePlugin({ statuses: [0, 200] }),
    ],
  }),
)

interface PushPayload {
  title?: string
  body?: string
  message?: string
  type?: string
  url?: string
  route?: string
  id?: string
  tag?: string
}

function resolveNotificationUrl(payload: PushPayload): string {
  const explicit = payload.url || payload.route
  if (explicit && explicit.startsWith('/')) return explicit

  switch (payload.type) {
    case 'inquiry':
      return '/landlord/inquiries'
    case 'inquiry_reply':
      return '/notifications'
    case 'property_submitted':
    case 'property_approved':
    case 'property_rejected':
    case 'property_changes':
    case 'property_removed':
    case 'listing_expired':
    case 'listing_expiring':
      return '/landlord/properties'
    case 'verification':
      return '/settings'
    case 'saved_property':
      return '/tenant/saved'
    case 'payment_success':
    case 'payment_failed':
    case 'subscription_active':
    case 'subscription_expiring':
      return '/pay'
    case 'property_pending':
    case 'report':
    case 'payment_issue':
    case 'new_user':
      return '/admin'
    default:
      return '/home'
  }
}

async function displayPushNotification(raw: PushPayload) {
  const title = raw.title?.trim() || 'ForRent Update'
  const body = raw.body?.trim() || raw.message?.trim() || 'You have a new rental update.'
  const targetUrl = resolveNotificationUrl(raw)
  const tag = raw.tag || (raw.type ? `forrent-${raw.type}` : 'forrent-update')

  await sw.registration.showNotification(title, {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: true,
    requireInteraction: raw.type === 'inquiry' || raw.type === 'inquiry_reply',
    data: {
      url: targetUrl,
      type: raw.type,
      id: raw.id,
    },
    actions: [{ action: 'open', title: 'View update' }],
  })
}

function parsePushData(data: { json: () => unknown; text: () => string } | null): PushPayload {
  if (!data) return {}
  try {
    const parsed = data.json()
    if (parsed && typeof parsed === 'object') return parsed as PushPayload
  } catch {
    // Fall back to plain text payload
  }
  try {
    const text = data.text()
    return text ? { body: text } : {}
  } catch {
    return {}
  }
}

// Web Push event: fires even when the browser or installed PWA is closed
sw.addEventListener('push', (event: { data: any; waitUntil: (p: Promise<unknown>) => void }) => {
  const payload = parsePushData(event.data)
  event.waitUntil(displayPushNotification(payload))
})

// Notification click: focus an open app window or launch a new one directly to the target route
sw.addEventListener(
  'notificationclick',
  (event: { notification: { close: () => void; data?: { url?: string } }; waitUntil: (p: Promise<unknown>) => void }) => {
    event.notification.close()
    const path = event.notification.data?.url || '/home'
    const destination = new URL(path, sw.location.origin).href

    event.waitUntil(
      sw.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then(async (windowClients) => {
          for (const client of windowClients) {
            if (client.url.startsWith(sw.location.origin)) {
              const focused = await client.focus()
              if (focused.navigate) {
                await focused.navigate(destination)
              } else {
                focused.postMessage({ type: 'NOTIFICATION_NAVIGATE', url: path })
              }
              return focused
            }
          }
          return sw.clients.openWindow(destination)
        }),
    )
  },
)

// Client messages for local background alerts or immediate SW activation
sw.addEventListener('message', (event: { data?: any; waitUntil?: (p: Promise<unknown>) => void }) => {
  const msg = event.data
  if (!msg || typeof msg !== 'object') return

  if (msg.type === 'SKIP_WAITING') {
    sw.skipWaiting()
    return
  }

  if (msg.type === 'SHOW_LOCAL_NOTIFICATION' && msg.payload) {
    const p = displayPushNotification(msg.payload as PushPayload)
    if (event.waitUntil) event.waitUntil(p)
  }
})

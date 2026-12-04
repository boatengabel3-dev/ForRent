import { isConfigured } from './supabase'

const LOCAL_OR_PREVIEW_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '[::1]',
])

export function isRestrictedAdminHost(hostname?: string): boolean {
  const host = (
    hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '')
  )
    .trim()
    .toLowerCase()

  if (!host) return true
  if (LOCAL_OR_PREVIEW_HOSTS.has(host)) return true
  if (host.endsWith('.local') || host.endsWith('.localhost')) return true
  if (host.startsWith('ais-dev-') || host.startsWith('ais-pre-')) return true
  if (host.endsWith('.run.app')) return true
  if (host === 'aistudio.google.com' || host.endsWith('.aistudio.google.com')) return true
  if (host.endsWith('.webcontainer.io')) return true

  // Also block when embedded inside an AI Studio iframe
  if (!hostname && typeof window !== 'undefined') {
    try {
      const ancestors = window.location.ancestorOrigins
      if (ancestors) {
        for (let i = 0; i < ancestors.length; i++) {
          const originHost = new URL(ancestors[i]).hostname.toLowerCase()
          if (
            originHost === 'aistudio.google.com' ||
            originHost.endsWith('.aistudio.google.com')
          ) {
            return true
          }
        }
      }
      if (document.referrer) {
        const refHost = new URL(document.referrer).hostname.toLowerCase()
        if (refHost === 'aistudio.google.com' || refHost.endsWith('.aistudio.google.com')) {
          return true
        }
      }
    } catch {
      // Ignore cross-origin frame inspection errors
    }
  }

  return false
}

export function getSupabaseHostLabel(): string {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
  if (!url) return ''
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

export function isSupabaseUrlLive(): boolean {
  const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
  if (!url || url.includes('YOUR-PROJECT-REF')) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && !isRestrictedAdminHost(parsed.hostname)
  } catch {
    return false
  }
}

/**
 * Admin console is strictly disabled on localhost and AI Studio preview domains,
 * and requires an active connection to the live Supabase project.
 */
export function isAdminConsoleAccessible(): boolean {
  if (typeof window === 'undefined') return false
  if (!isConfigured || !isSupabaseUrlLive()) return false
  return !isRestrictedAdminHost()
}

export function getAdminRestrictionReason(): 'preview_or_local' | 'supabase_disconnected' | null {
  if (typeof window === 'undefined') return 'preview_or_local'
  if (isRestrictedAdminHost()) return 'preview_or_local'
  if (!isConfigured || !isSupabaseUrlLive()) return 'supabase_disconnected'
  return null
}

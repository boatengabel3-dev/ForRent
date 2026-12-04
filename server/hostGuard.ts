import type { Request } from 'express'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]'])

function extractHostname(value?: string | null): string {
  if (!value) return ''
  const first = value.split(',')[0]?.trim().toLowerCase() ?? ''
  if (!first) return ''
  if (first.startsWith('http://') || first.startsWith('https://')) {
    try {
      return new URL(first).hostname.toLowerCase()
    } catch {
      return ''
    }
  }
  // Strip port safely (IPv4/domain or bracketed IPv6)
  if (first.startsWith('[')) {
    const end = first.indexOf(']')
    return end > 0 ? first.slice(0, end + 1) : first
  }
  const colon = first.indexOf(':')
  return colon > -1 ? first.slice(0, colon) : first
}

export function isRestrictedHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase()
  if (!h) return true
  if (LOCAL_HOSTS.has(h)) return true
  if (h.endsWith('.local') || h.endsWith('.localhost')) return true
  if (h.startsWith('ais-dev-') || h.startsWith('ais-pre-')) return true
  if (h.endsWith('.run.app')) return true
  if (h === 'aistudio.google.com' || h.endsWith('.aistudio.google.com')) return true
  if (h.endsWith('.webcontainer.io')) return true
  return false
}

export function isRestrictedRequestHost(req: Request): boolean {
  const candidates = [
    req.get('x-forwarded-host'),
    req.get('host'),
    req.get('origin'),
    req.get('referer'),
    req.hostname,
  ]
  for (const raw of candidates) {
    const host = extractHostname(raw)
    if (host && isRestrictedHostname(host)) {
      return true
    }
  }
  const primary = extractHostname(req.get('x-forwarded-host') || req.get('host') || req.hostname)
  return isRestrictedHostname(primary)
}

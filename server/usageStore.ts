import fs from 'node:fs'
import path from 'node:path'

export type AiFeatureType =
  | 'voice_assistant'
  | 'live_translate'
  | 'text_translate'
  | 'audio_transcribe'
  | 'voice_search'
  | 'listing_draft'
  | 'search_grounding'
  | 'maps_grounding'

export type AiEventStatus = 'success' | 'fallback' | 'error'

export interface AiUsageEvent {
  id: string
  feature: AiFeatureType
  status: AiEventStatus
  userRole: string
  language: string
  latencyMs?: number
  createdAt: string
  detail?: string
}

const STORE_PATH = path.resolve(process.cwd(), '.forrent-ai-events.json')
const MAX_EVENTS = 5000

let eventsCache: AiUsageEvent[] | null = null

function loadEvents(): AiUsageEvent[] {
  if (eventsCache) return eventsCache
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8')
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        eventsCache = parsed
        return eventsCache
      }
    }
  } catch {
    // Ignore unreadable cache file and start clean
  }
  eventsCache = []
  return eventsCache
}

function persistEvents(list: AiUsageEvent[]) {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(list), 'utf8')
  } catch {
    // Non-fatal in read-only or restricted filesystems
  }
}

export function recordAiEvent(input: {
  feature: AiFeatureType
  status: AiEventStatus
  userRole?: string
  language?: string
  latencyMs?: number
  detail?: string
}): AiUsageEvent {
  const list = loadEvents()
  const evt: AiUsageEvent = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    feature: input.feature,
    status: input.status,
    userRole: input.userRole || 'guest',
    language: input.language || 'en',
    latencyMs: typeof input.latencyMs === 'number' ? Math.max(0, Math.round(input.latencyMs)) : undefined,
    createdAt: new Date().toISOString(),
    detail: input.detail ? input.detail.slice(0, 140) : undefined,
  }
  list.push(evt)
  if (list.length > MAX_EVENTS) {
    list.splice(0, list.length - MAX_EVENTS)
  }
  persistEvents(list)
  return evt
}

export function queryAiMetrics(filters: {
  from?: string
  to?: string
  userRole?: string
  status?: string
  feature?: string
}) {
  const all = loadEvents()
  const fromMs = filters.from ? new Date(filters.from).getTime() : 0
  const toMs = filters.to ? new Date(filters.to).getTime() : Number.MAX_SAFE_INTEGER

  const filtered = all.filter((e) => {
    const t = new Date(e.createdAt).getTime()
    if (fromMs && t < fromMs) return false
    if (toMs && t > toMs) return false
    if (filters.userRole && e.userRole !== filters.userRole) return false
    if (filters.status && e.status !== filters.status) return false
    if (filters.feature && e.feature !== filters.feature) return false
    return true
  })

  const byFeature: Record<string, number> = {
    voice_assistant: 0,
    live_translate: 0,
    text_translate: 0,
    audio_transcribe: 0,
    voice_search: 0,
    listing_draft: 0,
    search_grounding: 0,
    maps_grounding: 0,
  }
  const byStatus: Record<string, number> = { success: 0, fallback: 0, error: 0 }
  const byLanguage: Record<string, number> = {}
  const byRole: Record<string, number> = {}
  const dailyMap: Record<string, number> = {}

  let latencyTotal = 0
  let latencyCount = 0

  for (const e of filtered) {
    byFeature[e.feature] = (byFeature[e.feature] ?? 0) + 1
    byStatus[e.status] = (byStatus[e.status] ?? 0) + 1
    byLanguage[e.language] = (byLanguage[e.language] ?? 0) + 1
    byRole[e.userRole] = (byRole[e.userRole] ?? 0) + 1
    const day = e.createdAt.slice(0, 10)
    dailyMap[day] = (dailyMap[day] ?? 0) + 1
    if (typeof e.latencyMs === 'number') {
      latencyTotal += e.latencyMs
      latencyCount += 1
    }
  }

  return {
    total: filtered.length,
    avgLatencyMs: latencyCount > 0 ? Math.round(latencyTotal / latencyCount) : 0,
    byFeature,
    byStatus,
    byLanguage,
    byRole,
    daily: Object.entries(dailyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, count]) => ({ day, count })),
    recent: filtered.slice(-25).reverse(),
  }
}

import type { RentPeriod } from './types'

/** Money is integer pesewas everywhere. These helpers only format. */
export const ghs = (pesewas: number | null | undefined) => {
  const v = (pesewas ?? 0) / 100
  return 'GH₵' + v.toLocaleString('en-GH', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
}

export const ghsCode = (pesewas: number | null | undefined) => {
  const v = (pesewas ?? 0) / 100
  return 'GHS ' + v.toLocaleString('en-GH', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
}

export function extractRentPeriod(row: { rent_period?: string | null; utilities_note?: string | null }): RentPeriod {
  if (row.rent_period === 'year' || row.rent_period === 'week' || row.rent_period === 'month') {
    return row.rent_period
  }
  const note = row.utilities_note || ''
  if (/\[period:year\]/i.test(note)) return 'year'
  if (/\[period:week\]/i.test(note)) return 'week'
  return 'month'
}

export function cleanUtilitiesNote(note?: string | null): string {
  return (note || '').replace(/\s*\[period:(month|year|week)\]\s*/gi, '').trim()
}

export const rentPeriodUnit = (period?: RentPeriod | string | null) =>
  period === 'year' ? 'year' : period === 'week' ? 'week' : 'month'

/** Great-circle distance in km between two real lat/lng coordinate pairs. */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2)
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const CITY_CENTER_COORDS: Record<string, { lat: number; lng: number }> = {
  accra: { lat: 5.6037, lng: -0.187 },
  kumasi: { lat: 6.6885, lng: -1.6244 },
  tema: { lat: 5.6698, lng: -0.0166 },
  'cape coast': { lat: 5.1053, lng: -1.2466 },
  takoradi: { lat: 4.9016, lng: -1.7831 },
  sunyani: { lat: 7.3349, lng: -2.3123 },
  tamale: { lat: 9.4075, lng: -0.8534 },
  koforidua: { lat: 6.0941, lng: -0.2591 },
  ho: { lat: 6.6101, lng: 0.4785 },
  obuasi: { lat: 6.202, lng: -1.662 },
}

export function cityCoordsFor(city?: string | null): { lat: number; lng: number } | null {
  if (!city) return null
  return CITY_CENTER_COORDS[city.trim().toLowerCase()] ?? null
}

export const cediToPesewas = (cedi: number) => Math.round(cedi * 100)
export const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–')
export const fmtDateTime = (d?: string | null) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–')
export const daysLeft = (d?: string | null) => (d ? Math.max(0, Math.ceil((new Date(d).getTime() - Date.now()) / 86400000)) : 0)

/** Normalises Ghanaian numbers (+233… or 0…) to +233XXXXXXXXX. Returns null when invalid. */
export const normalizeGhPhone = (raw: string) => {
  const s = raw.replace(/[\s-]/g, '')
  const m = s.match(/^(?:\+233|233|0)((?:20|23|24|25|26|27|28|29|50|53|54|55|56|57|59)\d{7})$/)
  return m ? '+233' + m[1] : null
}
export const csv = (rows: Record<string, unknown>[]) => {
  if (!rows.length) return ''
  const keys = Object.keys(rows[0])
  const esc = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`
  return [keys.join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\n')
}
export const download = (name: string, text: string) => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click(); URL.revokeObjectURL(a.href)
}

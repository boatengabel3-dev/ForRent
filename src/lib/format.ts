/** Money is integer pesewas everywhere. These helpers only format. */
export const ghs = (pesewas: number | null | undefined) => {
  const v = (pesewas ?? 0) / 100
  return 'GH₵' + v.toLocaleString('en-GH', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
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

/** Dependency-free SVG charts fed by real query results. */
const W = 640, H = 220, P = { l: 44, r: 12, t: 12, b: 28 }

export function LineChart({ data, series, format = (n: number) => String(n) }: { data: { label: string; [k: string]: any }[]; series: { key: string; color: string; name: string }[]; format?: (n: number) => string }) {
  if (!data.length) return <p className="muted small">No data for this range.</p>
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0)))
  const x = (i: number) => P.l + (data.length === 1 ? 0 : (i * (W - P.l - P.r)) / (data.length - 1))
  const y = (v: number) => H - P.b - (v / max) * (H - P.t - P.b)
  const ticks = [0, .5, 1].map((t) => t * max)
  const step = Math.ceil(data.length / 6)
  return (
    <>
      <div className="legend">{series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.name}</span>)}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Line chart">
        {ticks.map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" /><text x={P.l - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="var(--ink-soft)">{format(Math.round(t))}</text></g>)}
        {series.map((s) => <polyline key={s.key} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" points={data.map((d, i) => `${x(i)},${y(Number(d[s.key]) || 0)}`).join(' ')} />)}
        {data.map((d, i) => i % step === 0 && <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--ink-soft)">{d.label}</text>)}
      </svg>
    </>
  )
}

export function BarChart({ data, color = 'var(--ink-accent)', format = (n: number) => String(n) }: { data: { label: string; value: number }[]; color?: string; format?: (n: number) => string }) {
  if (!data.length) return <p className="muted small">No data for this range.</p>
  const max = Math.max(1, ...data.map((d) => d.value)); const bw = (W - P.l - P.r) / data.length
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Bar chart">
      {[0, .5, 1].map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={H - P.b - t * (H - P.t - P.b)} y2={H - P.b - t * (H - P.t - P.b)} stroke="var(--line)" /><text x={P.l - 6} y={H - P.b - t * (H - P.t - P.b) + 4} textAnchor="end" fontSize="10" fill="var(--ink-soft)">{format(Math.round(t * max))}</text></g>)}
      {data.map((d, i) => { const h = (d.value / max) * (H - P.t - P.b); return <g key={i}><rect x={P.l + i * bw + bw * .18} y={H - P.b - h} width={bw * .64} height={h} rx="4" fill={color} /><text x={P.l + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--ink-soft)">{d.label}</text></g> })}
    </svg>
  )
}

export function HBars({ data, format = (n: number) => String(n) }: { data: { label: string; value: number }[]; format?: (n: number) => string }) {
  if (!data.length) return <p className="muted small">No data yet.</p>
  const max = Math.max(1, ...data.map((d) => d.value))
  return <>{data.map((d) => <div className="hbar" key={d.label}><span>{d.label}</span><div><i style={{ width: `${(d.value / max) * 100}%` }} /></div><b>{format(d.value)}</b></div>)}</>
}

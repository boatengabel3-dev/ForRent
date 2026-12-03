import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { MEDIA } from '../lib/media'

export const Logo = ({
  to = '/',
  variant = 'default',
}: {
  to?: string
  variant?: 'default' | 'full'
}) => (
  <Link to={to} className={`logo${variant === 'full' ? ' logo-full' : ''}`} aria-label="ForRent home">
    {variant === 'full' ? (
      <span className="logo-wordmark-wrap">
        <img src={MEDIA.logoFull} alt="ForRent – Find. Rent. Live Better." className="logo-wordmark-img" />
      </span>
    ) : (
      <>
        <span className="logo-mark">
          <img src={MEDIA.logoIcon} alt="ForRent icon" />
        </span>
        ForRent
      </>
    )}
  </Link>
)
export const Spinner = () => <div className="spinner" role="status" aria-label="Loading" />
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><h3>{title}</h3>{children}</div>
export const Kente = ({ thick }: { thick?: boolean }) => <div className={`kente${thick ? ' thick' : ''}`} aria-hidden />

export function Skeleton({
  width = '100%',
  height = 16,
  radius,
  className = '',
  style,
}: {
  width?: number | string
  height?: number | string
  radius?: number | string
  className?: string
  style?: CSSProperties
}) {
  return (
    <span
      className={`skel ${className}`.trim()}
      aria-hidden
      style={{ width, height, borderRadius: radius, ...style }}
    />
  )
}

export function PropertyCardSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid cards" role="status" aria-label="Loading properties">
      {Array.from({ length: count }).map((_, i) => (
        <div className="card skel-card" key={i}>
          <Skeleton className="skel-media" height="auto" radius={0} />
          <div className="skel-body">
            <Skeleton width="48%" height={13} />
            <Skeleton width="84%" height={20} />
            <Skeleton width="55%" height={26} />
            <div className="row" style={{ gap: '1rem', marginTop: '.15rem' }}>
              <Skeleton width={58} height={14} />
              <Skeleton width={62} height={14} />
              <Skeleton width={88} height={14} />
            </div>
            <Skeleton width={108} height={36} radius={999} style={{ marginTop: '.35rem' }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function PropertyDetailSkeleton() {
  return (
    <div className="container section" role="status" aria-label="Loading property details">
      <div className="detail-layout">
        <div className="stack">
          <Skeleton className="skel-gallery" height="auto" />
          <div className="row">
            <Skeleton width={120} height={24} radius={999} />
            <Skeleton width={140} height={24} radius={999} />
          </div>
          <Skeleton width="72%" height={38} />
          <Skeleton width="46%" height={18} />
          <div className="facts">
            {Array.from({ length: 6 }).map((_, i) => (
              <div className="fact" key={i}>
                <Skeleton width="55%" height={12} style={{ marginBottom: '.45rem' }} />
                <Skeleton width="75%" height={18} />
              </div>
            ))}
          </div>
          <Skeleton width="100%" height={120} radius={16} />
        </div>
        <aside className="card stack">
          <Skeleton width="65%" height={34} />
          <Skeleton width="100%" height={16} />
          <Skeleton width="82%" height={16} />
          <Skeleton width="100%" height={46} radius={999} style={{ marginTop: '.6rem' }} />
        </aside>
      </div>
    </div>
  )
}

export function KpiSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="kpis" role="status" aria-label="Loading metrics">
      {Array.from({ length: count }).map((_, i) => (
        <div className="kpi" key={i}>
          <Skeleton width="60%" height={13} style={{ marginBottom: '.6rem' }} />
          <Skeleton width="45%" height={28} />
        </div>
      ))}
    </div>
  )
}

export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }} role="status" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, r) => (
        <div
          className="skel-row"
          key={r}
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} width={c === 0 ? '82%' : '64%'} height={16} />
          ))}
        </div>
      ))}
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="container skel-page" role="status" aria-label="Loading page">
      <Skeleton width="36%" height={32} />
      <Skeleton width="58%" height={16} />
      <KpiSkeleton count={4} />
      <TableSkeleton rows={4} cols={4} />
    </div>
  )
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); if (open) addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div className="modal glass" role="dialog" aria-modal="true" aria-label={title} initial={{ y: 24, scale: .97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 12, opacity: 0 }}>
            <div className="row between"><h3 style={{ margin: 0 }}>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
            <div style={{ marginTop: '1rem' }}>{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Counts up to a real, database-backed number. */
export function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(0); const raf = useRef(0)
  useEffect(() => {
    const start = performance.now(); const dur = 1200
    const tick = (t: number) => { const p = Math.min(1, (t - start) / dur); setN(Math.round(value * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf.current = requestAnimationFrame(tick) }
    raf.current = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf.current)
  }, [value])
  return <>{n.toLocaleString()}</>
}

export function Kpi({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return <div className="kpi"><div className="k-label">{icon}{label}</div><div className="k-val">{value}</div></div>
}

export function Badge({ tone = '', children }: { tone?: string; children: ReactNode }) { return <span className={`badge ${tone}`}>{children}</span> }

/** Simple pager state helper */
export function Pager({ page, setPage, total, size }: { page: number; setPage: (n: number) => void; total: number; size: number }) {
  const pages = Math.max(1, Math.ceil(total / size))
  return (
    <div className="pager">
      <button className="btn btn-ghost btn-sm" disabled={page <= 0} onClick={() => setPage(page - 1)}>Previous</button>
      <span className="small muted">Page {page + 1} of {pages}</span>
      <button className="btn btn-ghost btn-sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  )
}

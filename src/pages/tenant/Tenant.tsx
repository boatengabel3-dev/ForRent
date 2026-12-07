import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { Calendar, Heart, Home, MapPin, Search, ShieldCheck } from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useEntitled, useSavedIds } from '../../lib/hooks'
import { extractRentPeriod, ghs, rentPeriodUnit } from '../../lib/format'
import { typeLabel } from '../../lib/constants'
import { getCityImage } from '../../lib/media'
import { useToast } from '../../lib/toast'
import { Badge, Empty, PropertyCardSkeleton } from '../../components/Common'
import { toCard } from '../../components/PropertyCard'
import type { PropertyCardData } from '../../lib/types'

const ViewingBookingSheet = lazy(() =>
  import('../../components/ViewingBookingSheet').then((m) => ({ default: m.ViewingBookingSheet })),
)

export default function Tenant({ page }: { page?: string }) {
  void page
  return <Saved />
}

function SavedPropertyRow({
  p,
  onUnsave,
  onBook,
}: {
  p: PropertyCardData
  onUnsave: (id: string) => void
  onBook: (p: PropertyCardData) => void
}) {
  const [imgErr, setImgErr] = useState(false)
  const imgUrl = !imgErr ? p.cover_url || getCityImage(p.city) : null

  return (
    <article className="lg-saved-card">
      <div className="lg-saved-thumb">
        {imgUrl ? (
          <img
            src={imgUrl}
            alt={p.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
          />
        ) : (
          <div className="prop-fallback" style={{ position: 'relative', height: '100%' }}>
            <Home size={28} />
          </div>
        )}
      </div>

      <button
        type="button"
        className="icon-btn prop-save on lg-saved-heart"
        onClick={() => onUnsave(p.id)}
        aria-pressed="true"
        aria-label={`Remove ${p.title} from saved`}
      >
        <Heart size={16} fill="currentColor" />
      </button>

      <div className="lg-saved-info">
        <div className="row" style={{ gap: '.4rem', flexWrap: 'wrap' }}>
          {p.landlord_verified && (
            <Badge tone="ok">
              <ShieldCheck size={11} /> Verified
            </Badge>
          )}
          <span
            className="small"
            style={{
              color: 'var(--ink-soft)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '.22rem',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            <MapPin size={12} color="#E5BA58" />
            {[p.neighbourhood, p.city].filter(Boolean).join(', ')}
          </span>
        </div>

        <h3
          className="prop-title"
          style={{
            fontSize: '.98rem',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {p.title}
        </h3>

        <div className="row between" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <span
            className="prop-price"
            style={{ fontSize: '1.12rem', fontVariantNumeric: 'tabular-nums' }}
          >
            {ghs(p.monthly_rent)} <small>/ {rentPeriodUnit(extractRentPeriod(p))}</small>
          </span>
          <span className="small muted">
            {p.bedrooms}bd · {p.bathrooms}ba · {typeLabel(p.property_type)}
          </span>
        </div>

        <div
          className="row"
          style={{ gap: '.45rem', marginTop: '.22rem', flexWrap: 'wrap' }}
        >
          <button
            type="button"
            className="btn btn-gold btn-sm"
            style={{ minHeight: 34, padding: '.32rem .75rem', fontSize: '.78rem' }}
            onClick={() => onBook(p)}
          >
            <Calendar size={13} />
            Book Viewing
          </button>
          <Link
            to={`/properties/${p.id}`}
            className="btn btn-ghost btn-sm"
            style={{ minHeight: 34, padding: '.32rem .75rem', fontSize: '.78rem' }}
          >
            Details
          </Link>
        </div>
      </div>
    </article>
  )
}

function Saved() {
  const { profile } = useAuth()
  const { entitled } = useEntitled()
  const { toggle } = useSavedIds()
  const toast = useToast()
  const [bookingProp, setBookingProp] = useState<PropertyCardData | null>(null)

  const q = useQuery({
    queryKey: ['saved-list', profile?.id, entitled],
    enabled: isConfigured && Boolean(profile?.id),
    queryFn: async () => {
      const { data } = await supabase
        .from('saved_properties')
        .select(
          'property_id, properties(id,title,property_type,region,city,neighbourhood,monthly_rent,bedrooms,bathrooms,availability_status,landlord_verified,is_seed,listing_status,property_images(image_url,is_cover,display_order))'
        )
        .order('created_at', { ascending: false })
      return (data ?? [])
        .map((r: any) => r.properties)
        .filter(Boolean)
        .filter((p: any) => p.listing_status === 'published')
        .map(toCard)
    },
  })

  const handleUnsave = (id: string) => {
    toggle.mutate(id, {
      onError: () => toast('Could not remove property from saved.', 'bad'),
    })
  }

  return (
    <>
      {!entitled && (
        <div className="alert" style={{ marginBottom: '1rem' }}>
          Your saved listings are hidden while search access is inactive.{' '}
          <Link to="/pay">Unlock access</Link>
        </div>
      )}

      <AnimatePresence mode="wait">
        {q.isLoading ? (
          <PropertyCardSkeleton key="saved-skel" count={3} />
        ) : q.data?.length ? (
          <motion.div
            key="saved-grid"
            className="lg-saved-grid"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          >
            {q.data.map((p) => (
              <SavedPropertyRow
                key={p.id}
                p={p}
                onUnsave={handleUnsave}
                onBook={setBookingProp}
              />
            ))}
          </motion.div>
        ) : (
          <motion.div
            key="saved-empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Empty title="Nothing saved yet">
              <p>Tap the heart on a property to keep it here for quick booking.</p>
              <Link className="btn btn-gold" to="/explore">
                <Search size={16} />
                Find a house
              </Link>
            </Empty>
          </motion.div>
        )}
      </AnimatePresence>

      {bookingProp && (
        <Suspense fallback={null}>
          <ViewingBookingSheet
            property={bookingProp}
            open={Boolean(bookingProp)}
            onClose={() => setBookingProp(null)}
          />
        </Suspense>
      )}
    </>
  )
}

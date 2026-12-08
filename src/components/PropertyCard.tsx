import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Bath, BedDouble, Calendar, Heart, Home, MapPin, ShieldCheck } from 'lucide-react'
import { extractRentPeriod, ghs, ghsCode, rentPeriodUnit } from '../lib/format'
import { typeLabel } from '../lib/constants'
import { getCityImage } from '../lib/media'
import { Badge } from './Common'
import { Tilt3DCard } from './Motion3D'
import { useAuth } from '../context/AuthContext'
import { useSavedIds } from '../lib/hooks'
import { useToast } from '../lib/toast'
import type { PropertyCardData } from '../lib/types'

export function PropertyCard({
  p,
  onQuickView,
  dataTour,
  distanceKm,
}: {
  p: PropertyCardData
  onQuickView?: (p: PropertyCardData) => void
  dataTour?: string
  distanceKm?: number | null
}) {
  const { profile } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const { ids, toggle } = useSavedIds()
  const [imgFailed, setImgFailed] = useState(false)
  const saved = ids.includes(p.id)
  const displayImg = !imgFailed ? p.cover_url || getCityImage(p.city) : null

  const onSave = () => {
    if (!profile) return nav('/login')
    toggle.mutate(
      { id: p.id, item: p },
      {
        onSuccess: (added) => toast(added ? 'Property added to Saved.' : 'Removed from Saved.', 'ok'),
        onError: () => toast('Could not update saved properties.', 'bad'),
      },
    )
  }

  return (
    <Tilt3DCard intensity={6} lift={-5}>
      <article className="prop-card" data-tour={dataTour}>
        <div className="prop-media">
          {displayImg ? (
            <img
              src={displayImg}
              alt={p.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="prop-fallback">
              <Home size={40} />
            </div>
          )}
          <div className="prop-badges">
            {p.landlord_verified && (
              <Badge tone="ok">
                <ShieldCheck size={12} /> Verified
              </Badge>
            )}
            {p.availability_status !== 'available' && (
              <Badge tone="warn">{p.availability_status}</Badge>
            )}
            {typeof distanceKm === 'number' && Number.isFinite(distanceKm) && (
              <Badge tone="gold">{distanceKm.toFixed(1)} km away</Badge>
            )}
          </div>
          <motion.button
            type="button"
            className={`icon-btn prop-save${saved ? ' on' : ''}`}
            onClick={onSave}
            aria-pressed={saved}
            aria-label={saved ? 'Remove from saved' : 'Save property'}
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.88 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
          >
            <Heart size={17} fill={saved ? 'currentColor' : 'none'} />
          </motion.button>
        </div>

        <div className="prop-body">
          <div className="prop-loc">
            <MapPin size={14} />
            {[p.neighbourhood, p.city, p.region].filter(Boolean).join(', ')}
          </div>
          <h3 className="prop-title">{p.title}</h3>
          <div className="prop-price">
            {ghs(p.monthly_rent)} <small>/ {rentPeriodUnit(extractRentPeriod(p))}</small>
            <span className="sr-only"> ({ghsCode(p.monthly_rent)})</span>
          </div>
          <div className="prop-meta">
            <span>
              <BedDouble size={15} /> {p.bedrooms} beds
            </span>
            <span>
              <Bath size={15} /> {p.bathrooms} baths
            </span>
            <span>{typeLabel(p.property_type)}</span>
          </div>
          {onQuickView ? (
            <div className="prop-actions-row">
              <button
                type="button"
                className="btn btn-gold btn-sm"
                onClick={() => onQuickView(p)}
              >
                <Calendar size={14} />
                Book Viewing
              </button>
              <Link className="btn btn-ghost btn-sm" to={`/properties/${p.id}`}>
                Details
              </Link>
            </div>
          ) : (
            <Link
              className="btn btn-primary btn-sm"
              style={{ marginTop: '.4rem' }}
              to={`/properties/${p.id}`}
            >
              View Details
            </Link>
          )}
        </div>
      </article>
    </Tilt3DCard>
  )
}

/** Normalises a row from the `properties` table (with property_images) into card data. */
export const toCard = (r: any): PropertyCardData => ({
  ...r,
  cover_url:
    r.cover_url ??
    ([...(r.property_images ?? [])].sort(
      (a: any, b: any) => Number(b.is_cover) - Number(a.is_cover) || a.display_order - b.display_order
    )[0]?.image_url ??
      null),
})

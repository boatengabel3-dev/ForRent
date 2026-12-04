import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Heart, MapPin, BedDouble, Bath, ShieldCheck, Home } from 'lucide-react'
import { extractRentPeriod, ghs, ghsCode, rentPeriodUnit } from '../lib/format'
import { typeLabel } from '../lib/constants'
import { getCityImage } from '../lib/media'
import { Badge } from './Common'
import { Tilt3DCard } from './Motion3D'
import { useAuth } from '../context/AuthContext'
import { useSavedIds } from '../lib/hooks'
import { useToast } from '../lib/toast'
import type { PropertyCardData } from '../lib/types'

export function PropertyCard({ p }: { p: PropertyCardData }) {
  const { profile } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const { ids, toggle } = useSavedIds()
  const [imgFailed, setImgFailed] = useState(false)
  const saved = ids.includes(p.id)
  const displayImg = !imgFailed ? p.cover_url || getCityImage(p.city) : null

  const onSave = () => {
    if (!profile) return nav('/login')
    if (profile.role !== 'tenant') return toast('Only tenant accounts can save properties.')
    toggle.mutate(p.id, { onError: () => toast('Could not update saved properties.', 'bad') })
  }

  return (
    <Tilt3DCard intensity={7} lift={-6}>
      <article className="prop-card">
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
            <div className="prop-fallback adinkra">
              <Home size={40} />
            </div>
          )}
          <div className="prop-badges">
            {p.landlord_verified && (
              <Badge tone="ok">
                <ShieldCheck size={12} />
                Verified landlord
              </Badge>
            )}
            <Badge tone={p.availability_status === 'available' ? 'gold' : 'warn'}>
              {p.availability_status === 'available' ? 'Available' : p.availability_status}
            </Badge>
            {p.is_seed && <Badge>Sample listing</Badge>}
          </div>
          <motion.button
            type="button"
            className={`icon-btn prop-save${saved ? ' on' : ''}`}
            onClick={onSave}
            aria-pressed={saved}
            aria-label={saved ? 'Remove from saved' : 'Save property'}
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.86 }}
            transition={{ type: 'spring', stiffness: 420, damping: 20 }}
          >
            <Heart size={18} fill={saved ? 'currentColor' : 'none'} />
          </motion.button>
        </div>
        <div className="prop-body">
          <div className="prop-loc">
            <MapPin size={14} />
            {[p.neighbourhood, p.city].filter(Boolean).join(', ')}
          </div>
          <h3 className="prop-title">{p.title}</h3>
          <div className="prop-price">
            {ghs(p.monthly_rent)} <small>/ {rentPeriodUnit(extractRentPeriod(p))}</small>
            <span className="sr-only"> ({ghsCode(p.monthly_rent)})</span>
          </div>
          <div className="prop-meta">
            <span>
              <BedDouble size={15} />
              {p.bedrooms} bed
            </span>
            <span>
              <Bath size={15} />
              {p.bathrooms} bath
            </span>
            <span>{typeLabel(p.property_type)}</span>
          </div>
          <Link className="btn btn-ghost btn-sm" to={`/properties/${p.id}`} style={{ marginTop: '.4rem' }}>
            View details
          </Link>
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

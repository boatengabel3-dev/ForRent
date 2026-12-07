import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BookmarkCheck,
  Calendar,
  Compass,
  Heart,
  Home,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { readLocalSavedIds, readLocalSavedSnapshots, useEntitled, useSavedIds } from '../../lib/hooks'
import { extractRentPeriod, ghs, rentPeriodUnit } from '../../lib/format'
import { typeLabel } from '../../lib/constants'
import { getCityImage, SHOWCASE_PROPERTIES } from '../../lib/media'
import { useToast } from '../../lib/toast'
import { Badge, Empty, PropertyCardSkeleton } from '../../components/Common'
import { FlyIn } from '../../components/Motion3D'
import { toCard } from '../../components/PropertyCard'
import type { PropertyCardData } from '../../lib/types'

const ViewingBookingSheet = lazy(() =>
  import('../../components/ViewingBookingSheet').then((m) => ({ default: m.ViewingBookingSheet })),
)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SELECT_FIELDS =
  'id,title,property_type,region,city,neighbourhood,monthly_rent,utilities_note,latitude,longitude,bedrooms,bathrooms,furnished,availability_status,landlord_verified,is_seed,listing_status,property_images(image_url,is_cover,display_order)'

type SortOption = 'recent' | 'price_asc' | 'price_desc' | 'bedrooms_desc'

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
      <Link to={`/properties/${p.id}`} className="lg-saved-thumb" aria-label={p.title}>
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
      </Link>

      <button
        type="button"
        className="icon-btn prop-save on lg-saved-heart"
        onClick={() => onUnsave(p.id)}
        aria-pressed="true"
        aria-label={`Remove ${p.title} from saved`}
        title="Remove from Saved"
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
          {p.availability_status && p.availability_status !== 'available' && (
            <Badge tone="warn">{p.availability_status}</Badge>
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
            {[p.neighbourhood, p.city, p.region].filter(Boolean).join(', ')}
          </span>
        </div>

        <Link
          to={`/properties/${p.id}`}
          style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}
        >
          <h3
            className="prop-title"
            style={{
              fontSize: '1.02rem',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {p.title}
          </h3>
        </Link>

        <div className="row between" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <span
            className="prop-price"
            style={{ fontSize: '1.16rem', fontVariantNumeric: 'tabular-nums' }}
          >
            {ghs(p.monthly_rent)} <small>/ {rentPeriodUnit(extractRentPeriod(p))}</small>
          </span>
          <span className="small muted">
            {p.bedrooms}bd · {p.bathrooms}ba · {typeLabel(p.property_type)}
          </span>
        </div>

        <div className="row" style={{ gap: '.5rem', marginTop: '.28rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-gold btn-sm"
            onClick={() => onBook(p)}
          >
            <Calendar size={14} />
            Book Viewing
          </button>
          <Link to={`/properties/${p.id}`} className="btn btn-ghost btn-sm">
            Details
          </Link>
        </div>
      </div>
    </article>
  )
}

export default function SavedProperties({ embedded = false }: { embedded?: boolean }) {
  const nav = useNavigate()
  const { profile } = useAuth()
  const { entitled } = useEntitled()
  const { ids, loading: idsLoading, toggle, clearAll } = useSavedIds()
  const toast = useToast()

  const handleBookClick = (prop: PropertyCardData) => {
    if (!entitled) {
      nav(`/pay?property=${encodeURIComponent(prop.id)}&intent=book`, {
        state: {
          property: prop,
          intent: 'book',
          from: `/properties/${prop.id}?intent=book`,
        },
      })
      return
    }
    setBookingProp(prop)
  }

  const [bookingProp, setBookingProp] = useState<PropertyCardData | null>(null)
  const [search, setSearch] = useState('')
  const [regionFilter, setRegionFilter] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('recent')
  const [confirmClear, setConfirmClear] = useState(false)

  const q = useQuery({
    queryKey: ['saved-list', profile?.id, profile?.role, entitled, ids.join(',')],
    enabled: Boolean(profile?.id),
    queryFn: async () => {
      const uid = profile!.id
      const orderedIds = Array.from(new Set([...ids, ...readLocalSavedIds(uid)]))
      const snapshots = readLocalSavedSnapshots(uid)
      const map = new Map<string, PropertyCardData>()

      if (isConfigured && profile?.role === 'tenant') {
        const { data } = await supabase
          .from('saved_properties')
          .select(`property_id, properties(${SELECT_FIELDS})`)
          .eq('tenant_id', uid)
          .order('created_at', { ascending: false })
        for (const row of data ?? []) {
          const prop = (row as any).properties
          if (prop?.id) {
            map.set(prop.id, toCard(prop))
          }
        }
      }

      const missingUuids = orderedIds.filter((id) => UUID_RE.test(id) && !map.has(id))
      if (isConfigured && missingUuids.length > 0) {
        const { data } = await supabase
          .from('properties')
          .select(SELECT_FIELDS)
          .in('id', missingUuids)
        for (const prop of data ?? []) {
          if (prop?.id) {
            map.set(prop.id, toCard(prop))
          }
        }
      }

      for (const id of orderedIds) {
        if (!map.has(id)) {
          const showcase = SHOWCASE_PROPERTIES.find((s) => s.id === id)
          if (showcase) {
            map.set(id, toCard(showcase))
          } else if (snapshots[id]) {
            map.set(id, snapshots[id])
          }
        }
      }

      const items: PropertyCardData[] = []
      for (const id of orderedIds) {
        const card = map.get(id)
        if (card) items.push(card)
      }
      for (const card of map.values()) {
        if (!items.some((i) => i.id === card.id)) {
          items.push(card)
        }
      }
      return items
    },
  })

  const allItems = q.data ?? []

  const availableRegions = useMemo(
    () => Array.from(new Set(allItems.map((p) => p.region).filter(Boolean))).sort(),
    [allItems],
  )

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    const list = allItems.filter((p) => {
      if (regionFilter && p.region !== regionFilter) return false
      if (!query) return true
      const haystack = [p.title, p.city, p.neighbourhood, p.region, typeLabel(p.property_type)]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(query)
    })

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => a.monthly_rent - b.monthly_rent)
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => b.monthly_rent - a.monthly_rent)
    }
    if (sortBy === 'bedrooms_desc') {
      return [...list].sort((a, b) => b.bedrooms - a.bedrooms)
    }
    return list
  }, [allItems, regionFilter, search, sortBy])

  const lowestRent = useMemo(() => {
    if (!allItems.length) return null
    return Math.min(...allItems.map((p) => p.monthly_rent))
  }, [allItems])

  const verifiedCount = useMemo(
    () => allItems.filter((p) => p.landlord_verified).length,
    [allItems],
  )

  const handleUnsave = (id: string) => {
    toggle.mutate(id, {
      onSuccess: () => toast('Removed from Saved properties.', 'ok'),
      onError: () => toast('Could not remove property from saved.', 'bad'),
    })
  }

  const handleClearAll = () => {
    clearAll.mutate(undefined, {
      onSuccess: () => {
        setConfirmClear(false)
        setSearch('')
        setRegionFilter('')
        toast('Cleared all saved properties.', 'ok')
      },
      onError: () => toast('Could not clear saved properties.', 'bad'),
    })
  }

  const isLoading = idsLoading || q.isLoading

  const content = (
    <div className="stack">
      {!embedded && (
        <div className="subnav-head" style={{ paddingBottom: '1.1rem', marginBottom: '.5rem' }}>
          <nav className="crumb-bar" aria-label="Breadcrumb">
            <Link to="/home">Home</Link>
            <span aria-hidden="true">/</span>
            <Link to="/explore">Explore</Link>
            <span aria-hidden="true">/</span>
            <span>Saved Properties</span>
          </nav>
          <div className="row between" style={{ gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div>
              <h1 style={{ marginBottom: '.35rem' }}>Saved Properties</h1>
              <p className="muted" style={{ margin: 0, maxWidth: '58ch' }}>
                Compare bookmarked homes across Ghana, check availability, and schedule viewings in one place.
              </p>
            </div>
            <div className="row" style={{ gap: '.55rem' }}>
              <Link className="btn btn-gold btn-sm" to="/explore">
                <Compass size={15} />
                Explore Homes
              </Link>
              {allItems.length > 0 && !confirmClear && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmClear(true)}
                >
                  <Trash2 size={15} />
                  Clear All
                </button>
              )}
              {confirmClear && (
                <div className="row" style={{ gap: '.4rem' }}>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={clearAll.isPending}
                    onClick={handleClearAll}
                  >
                    {clearAll.isPending ? 'Clearing…' : 'Confirm Clear'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmClear(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!entitled && (
        <div className="alert">
          You can bookmark and compare homes for free. An Access Pass is only needed when you are ready to contact a landlord, reveal exact locations, or book a viewing.
        </div>
      )}

      {allItems.length > 0 && (
        <>
          <div className="grid g3">
            <FlyIn immediate direction="up" delay={0}>
              <div className="card flat">
                <div className="row" style={{ gap: '.5rem', color: 'var(--ink-soft)', fontSize: '.85rem', fontWeight: 700 }}>
                  <BookmarkCheck size={16} color="var(--gold-2)" />
                  <span>Saved Homes</span>
                </div>
                <div style={{ font: '700 1.65rem var(--font-display)', color: 'var(--ink-heading)', marginTop: '.2rem' }}>
                  {allItems.length}
                </div>
              </div>
            </FlyIn>
            <FlyIn immediate direction="up" delay={0.06}>
              <div className="card flat">
                <div className="row" style={{ gap: '.5rem', color: 'var(--ink-soft)', fontSize: '.85rem', fontWeight: 700 }}>
                  <ShieldCheck size={16} color="var(--ok)" />
                  <span>Verified Landlords</span>
                </div>
                <div style={{ font: '700 1.65rem var(--font-display)', color: 'var(--ink-heading)', marginTop: '.2rem' }}>
                  {verifiedCount}
                </div>
              </div>
            </FlyIn>
            <FlyIn immediate direction="up" delay={0.12}>
              <div className="card flat">
                <div className="row" style={{ gap: '.5rem', color: 'var(--ink-soft)', fontSize: '.85rem', fontWeight: 700 }}>
                  <SlidersHorizontal size={16} color="var(--gold-2)" />
                  <span>Starting Rent</span>
                </div>
                <div style={{ font: '700 1.65rem var(--font-display)', color: 'var(--ink-heading)', marginTop: '.2rem' }}>
                  {lowestRent !== null ? ghs(lowestRent) : '–'}
                </div>
              </div>
            </FlyIn>
          </div>

          <div className="card flat">
            <div className="saved-toolbar-grid">
              <div className="saved-search-wrap">
                <Search size={16} />
                <input
                  type="search"
                  className="input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter saved homes by title, city, or area…"
                  aria-label="Filter saved homes"
                />
              </div>
              <select
                className="input"
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value)}
                aria-label="Filter by region"
              >
                <option value="">All regions ({availableRegions.length})</option>
                {availableRegions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                className="input"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort saved properties"
              >
                <option value="recent">Sort: Recently saved</option>
                <option value="price_asc">Sort: Rent low to high</option>
                <option value="price_desc">Sort: Rent high to low</option>
                <option value="bedrooms_desc">Sort: Most bedrooms</option>
              </select>
            </div>
          </div>
        </>
      )}

      <AnimatePresence mode="wait">
        {isLoading ? (
          <PropertyCardSkeleton key="saved-skel" count={3} />
        ) : filteredItems.length ? (
          <motion.div
            key="saved-grid"
            className="lg-saved-grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {filteredItems.map((p, idx) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.36,
                  delay: Math.min(idx * 0.05, 0.3),
                  ease: [0.16, 1, 0.3, 1],
                }}
              >
                <SavedPropertyRow
                  p={p}
                  onUnsave={handleUnsave}
                  onBook={handleBookClick}
                />
              </motion.div>
            ))}
          </motion.div>
        ) : allItems.length > 0 ? (
          <motion.div
            key="saved-no-match"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Empty title="No saved homes match your filter">
              <p>Try clearing your search text or region filter.</p>
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => {
                  setSearch('')
                  setRegionFilter('')
                }}
              >
                Reset filters
              </button>
            </Empty>
          </motion.div>
        ) : (
          <motion.div
            key="saved-empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Empty title="Nothing saved yet">
              <p>Tap the heart icon on any listing to save it here for quick comparison and booking.</p>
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
    </div>
  )

  return embedded ? content : <div className="container section">{content}</div>
}

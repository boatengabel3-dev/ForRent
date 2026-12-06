import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Eye,
  Flag,
  LifeBuoy,
  Lock,
  MapPin,
  ShieldCheck,
} from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { CountUp, PropertyCardSkeleton, Kente } from '../../components/Common'
import { PropertyCard, toCard } from '../../components/PropertyCard'
import { Stagger3DGrid, Stagger3DItem, Tilt3DCard } from '../../components/Motion3D'
import { ViewingBookingSheet } from '../../components/ViewingBookingSheet'
import { useRegion } from '../../context/RegionContext'
import {
  FEATURED_CITIES,
  TENANT_FEE_FALLBACK,
  LANDLORD_FEE_FALLBACK,
} from '../../lib/constants'
import { ghs } from '../../lib/format'
import { useEntitled, useSettings } from '../../lib/hooks'
import { MEDIA, SHOWCASE_PROPERTIES, getCityImage } from '../../lib/media'
import type { PropertyCardData } from '../../lib/types'

const SELECT_CARD =
  'id,title,property_type,region,city,neighbourhood,monthly_rent,utilities_note,latitude,longitude,bedrooms,bathrooms,furnished,availability_status,landlord_verified,is_seed,property_images(image_url,is_cover,display_order)'

const container = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } }
const item = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } },
}

const HERO_PILLS = [
  { id: 'all', label: 'All Homes', type: '' },
  { id: 'verified', label: 'Verified', type: '' },
  { id: 'single_room', label: 'Single Room', type: 'single_room' },
  { id: 'chamber_hall_self_contained', label: 'Chamber & Hall', type: 'chamber_hall_self_contained' },
  { id: 'one_bedroom', label: '1-Bed', type: 'one_bedroom' },
  { id: 'two_bedroom', label: '2-Bed', type: 'two_bedroom' },
  { id: 'detached_house', label: 'House', type: 'detached_house' },
  { id: 'hostel', label: 'Hostel', type: 'hostel' },
]

export default function Home() {
  const nav = useNavigate()
  const { selectedRegion } = useRegion()
  const { entitled } = useEntitled()
  const [activePill, setActivePill] = useState('all')
  const [bookingProp, setBookingProp] = useState<PropertyCardData | null>(null)
  const settings = useSettings()
  const tFee = Number(settings.data?.tenant_fee_pesewas ?? TENANT_FEE_FALLBACK)
  const lFee = Number(settings.data?.landlord_fee_pesewas ?? LANDLORD_FEE_FALLBACK)

  const stats = useQuery({
    queryKey: ['public-stats'],
    enabled: isConfigured,
    queryFn: async () =>
      ((await supabase.rpc('public_stats')).data ?? null) as {
        properties: number
        verified_landlords: number
        cities: number
        connections: number
      } | null,
  })

  const regionalHomes = useQuery({
    queryKey: ['regional-homes', selectedRegion, entitled],
    enabled: Boolean(selectedRegion),
    queryFn: async () => {
      if (!isConfigured) {
        return SHOWCASE_PROPERTIES.filter((p) => p.region === selectedRegion)
      }
      if (entitled) {
        const { data } = await supabase
          .from('properties')
          .select(SELECT_CARD)
          .eq('listing_status', 'published')
          .eq('region', selectedRegion)
          .order('published_at', { ascending: false })
          .limit(6)
        if (data && data.length > 0) return data.map(toCard)
      }
      const rpcData = ((await supabase.rpc('get_property_previews', { p_limit: 12 })).data ?? []) as any[]
      const matched = rpcData.filter((p) => p.region === selectedRegion)
      return matched.length ? matched : SHOWCASE_PROPERTIES.filter((p) => p.region === selectedRegion)
    },
  })

  const previews = useQuery({
    queryKey: ['previews', 6],
    enabled: isConfigured,
    queryFn: async () =>
      ((await supabase.rpc('get_property_previews', { p_limit: 6 })).data ?? []) as any[],
  })

  const counts = useQuery({
    queryKey: ['loc-counts'],
    enabled: isConfigured,
    queryFn: async () =>
      ((await supabase.rpc('public_location_counts')).data ?? []) as {
        city: string
        count: number
      }[],
  })

  const countFor = (c: string) =>
    counts.data?.find((x) => x.city.toLowerCase() === c.toLowerCase())?.count ?? 0

  const goFilterPill = (pill: (typeof HERO_PILLS)[number]) => {
    setActivePill(pill.id)
    const p = new URLSearchParams()
    if (selectedRegion) p.set('region', selectedRegion)
    if (pill.id === 'verified') p.set('verified', '1')
    else if (pill.type) p.set('type', pill.type)
    else if (!selectedRegion) p.set('all', '1')
    const qs = p.toString()
    nav(qs ? `/explore?${qs}` : '/explore')
  }

  const S = stats.data
  const featuredList = previews.data?.length ? previews.data : SHOWCASE_PROPERTIES

  return (
    <>
      <section className="hero">
        <img
          className="hero-img"
          src={MEDIA.heroResidence}
          alt="Modern residential apartments and courtyard in East Legon, Accra"
          referrerPolicy="no-referrer"
        />
        <motion.div
          className="container hero-inner"
          variants={container}
          initial="hidden"
          animate="show"
        >
          <motion.h1 variants={item}>Find Your Home in Ghana</motion.h1>
          <motion.p variants={item} className="lead">
            Discover reviewed rental homes across all 16 regions with transparent GH₵ fees.
          </motion.p>

          {/* Horizontal Single-Line Filter Pills */}
          <motion.div variants={item} className="filter-pills-row" role="tablist" aria-label="Quick property types">
            {HERO_PILLS.map((pill) => {
              const active = activePill === pill.id
              return (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`filter-pill${active ? ' active' : ''}`}
                  onClick={() => goFilterPill(pill)}
                >
                  {pill.id === 'verified' && <ShieldCheck size={14} color="#8EF0BE" />}
                  {pill.label}
                </button>
              )
            })}
          </motion.div>

          {/* Interactive Map Preview */}
          <motion.div variants={item} className="lg-search-wrap">
            {/* Dark-Emerald & Gold-Artery Interactive Map Preview Card */}
            <Link
              to={
                selectedRegion
                  ? `/explore?view=map&region=${encodeURIComponent(selectedRegion)}`
                  : '/explore?view=map'
              }
              className="lg-map-preview-card"
            >
              <svg
                className="lg-map-preview-svg"
                viewBox="0 0 860 190"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="heroMapGlow" cx="62%" cy="48%" r="58%">
                    <stop offset="0%" stopColor="rgba(229,186,88,0.22)" />
                    <stop offset="100%" stopColor="rgba(9,23,18,0.92)" />
                  </radialGradient>
                </defs>
                <rect width="860" height="190" fill="url(#heroMapGlow)" />
                <path d="M-20 155 Q 280 118, 560 146 T 880 120 L 880 195 L -20 195 Z" fill="rgba(195,148,55,0.2)" />
                <path d="M40 25 C 240 75, 490 95, 810 38" fill="none" stroke="rgba(229,186,88,0.48)" strokeWidth="2.2" />
                <path d="M140 175 C 310 115, 510 65, 760 15" fill="none" stroke="rgba(229,186,88,0.34)" strokeWidth="1.8" />
                <path d="M355 8 C 380 75, 405 128, 425 182" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.4" />
                <circle cx="575" cy="64" r="6" fill="#E5BA58" style={{ animation: 'pinPulse 2.6s ease-in-out infinite' }} />
                <circle cx="575" cy="64" r="14" fill="rgba(229,186,88,0.24)" />
                <circle cx="382" cy="96" r="5" fill="#F6E299" style={{ animation: 'pinPulse 3s ease-in-out infinite' }} />
                <circle cx="712" cy="88" r="5.5" fill="#E5BA58" />
              </svg>

              <div className="lg-map-preview-head">
                <strong>Interactive Ghana Map</strong>
                <span>Explore homes by location{selectedRegion ? ` · ${selectedRegion}` : ' across all 16 regions'}</span>
              </div>

              <span className="btn btn-primary btn-sm lg-map-preview-cta">
                <MapPin size={14} color="#E5BA58" />
                Explore Map
                <ArrowRight size={14} />
              </span>
            </Link>
          </motion.div>

          {S && (
            <motion.div variants={item} className="stats" aria-label="Platform statistics">
              {(
                [
                  ['Properties listed', S.properties],
                  ['Verified landlords', S.verified_landlords],
                  ['Cities covered', S.cities],
                  ['Connections made', S.connections],
                ] as const
              ).map(([l, v]) => (
                <div key={l} className="stat-item">
                  <div className="stat-num">
                    <CountUp value={Number(v)} />
                  </div>
                  <div className="stat-label">{l}</div>
                </div>
              ))}
            </motion.div>
          )}
        </motion.div>
      </section>
      <Kente thick />

      {/* Personalized Location Availability Section (shown only when homes exist) */}
      {selectedRegion && (regionalHomes.isLoading || (regionalHomes.data?.length ?? 0) > 0) && (
        <section className="section container" style={{ paddingTop: '2.25rem', paddingBottom: '1rem' }}>
          <div className="row between" style={{ marginBottom: '1.35rem', gap: '1rem' }}>
            <div>
              <h2 style={{ marginBottom: '.2rem' }}>Available homes in {selectedRegion}</h2>
              <p className="muted" style={{ margin: 0 }}>
                Showing reviewed rental options based on where you are staying.
              </p>
            </div>
            <div className="row">
              <Link to="/regions" className="btn btn-ghost btn-sm">
                <MapPin size={15} />
                Switch region
              </Link>
              <Link
                to={`/explore?region=${encodeURIComponent(selectedRegion)}`}
                className="btn btn-gold btn-sm"
              >
                See all in {selectedRegion}
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {regionalHomes.isLoading ? (
            <PropertyCardSkeleton count={3} />
          ) : (
            <Stagger3DGrid gridKey={`home-region-${selectedRegion}`}>
              {regionalHomes.data!.map((p: any) => (
                <Stagger3DItem key={p.id}>
                  <PropertyCard p={p} onQuickView={(prop) => setBookingProp(prop)} />
                </Stagger3DItem>
              ))}
            </Stagger3DGrid>
          )}
        </section>
      )}

      {/* Featured Properties Across Ghana */}
      <section className="section container" style={{ paddingTop: '2rem' }}>
        <div className="row between" style={{ marginBottom: '1.5rem' }}>
          <div>
            <h2>{selectedRegion ? 'Featured homes across Ghana' : 'Featured properties'}</h2>
            <p className="muted" style={{ margin: 0 }}>
              Reviewed rental homes across Ghana&apos;s cities and regions.
            </p>
          </div>
          <Link to="/explore?all=1" className="btn btn-ghost">
            See all <ArrowRight size={16} />
          </Link>
        </div>

        <AnimatePresence mode="wait">
          {isConfigured && previews.isLoading ? (
            <PropertyCardSkeleton key="home-feed-skel" count={3} />
          ) : (
            <Stagger3DGrid gridKey="home-feed-cards">
              {featuredList.map((p) => (
                <Stagger3DItem key={p.id}>
                  <PropertyCard p={p} onQuickView={(prop) => setBookingProp(prop)} />
                </Stagger3DItem>
              ))}
            </Stagger3DGrid>
          )}
        </AnimatePresence>
      </section>

      {/* Cities Section */}
      <section className="section" style={{ background: 'var(--bg-subtle)' }}>
        <div className="container">
          <div className="row between" style={{ marginBottom: '1.25rem', gap: '1rem' }}>
            <div>
              <h2 style={{ marginBottom: '.2rem' }}>Explore by city</h2>
              <p className="muted" style={{ margin: 0 }}>
                Browse reviewed neighbourhoods across Ghana or switch between all 16 regions.
              </p>
            </div>
            <Link to="/regions" className="btn btn-ghost btn-sm">
              <MapPin size={15} />
              View all 16 regions
            </Link>
          </div>
          <div className="loc-grid">
            {FEATURED_CITIES.map((c) => {
              const cnt = countFor(c.city)
              return (
                <Tilt3DCard key={c.city} intensity={6} lift={-4}>
                  <Link
                    to={`/explore?city=${encodeURIComponent(c.city)}`}
                    className="loc-tile"
                  >
                    <img
                      className="loc-tile-img"
                      src={getCityImage(c.city)}
                      alt={`${c.city} rental neighbourhood`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                    <div className="loc-tile-scrim" />
                    <div className="loc-tile-body">
                      <strong>{c.city}</strong>
                      <span>
                        {isConfigured && cnt > 0
                          ? `${cnt} ${cnt === 1 ? 'listing' : 'listings'}`
                          : c.region}
                      </span>
                    </div>
                  </Link>
                </Tilt3DCard>
              )
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="section container">
        <h2>How it works</h2>
        <div className="grid g2" style={{ marginTop: '1.5rem' }}>
          <Tilt3DCard intensity={4} lift={-3}>
            <div className="card" style={{ height: '100%' }}>
              <h3>For tenants</h3>
              <div className="steps">
                {[
                  'Create an account and choose your Ghana region.',
                  `Unlock full search access for ${ghs(tFee)} for 30 days.`,
                  'Inspect homes and connect directly with verified landlords.',
                ].map((t, i) => (
                  <div className="step" key={i}>
                    <span className="step-n">{i + 1}</span>
                    <p style={{ margin: 0 }}>{t}</p>
                  </div>
                ))}
              </div>
            </div>
          </Tilt3DCard>
          <Tilt3DCard intensity={4} lift={-3}>
            <div className="card" style={{ height: '100%' }}>
              <h3>For landlords</h3>
              <div className="steps">
                {[
                  'Register your landlord profile and verify ID.',
                  `Submit your property and pay ${ghs(lFee)} per listing.`,
                  'Get approved and receive inquiries directly from tenants.',
                ].map((t, i) => (
                  <div className="step" key={i}>
                    <span className="step-n">{i + 1}</span>
                    <p style={{ margin: 0 }}>{t}</p>
                  </div>
                ))}
              </div>
            </div>
          </Tilt3DCard>
        </div>
      </section>

      {/* Safety & Trust */}
      <section className="section home-safety-section" style={{ background: 'linear-gradient(180deg, rgba(16, 40, 32, 0.94), #08130F)', color: '#F8F5ED' }}>
        <div className="container">
          <div className="row between" style={{ marginBottom: '1.5rem', gap: '1rem' }}>
            <div>
              <h2 style={{ color: '#fff', marginBottom: '.25rem' }}>What we do to keep renting safer</h2>
              <p style={{ color: 'rgba(248,245,237,.76)', margin: 0 }}>
                Built-in verification, transparent Ghana Cedis fees, and nationwide coverage.
              </p>
            </div>
            <Link to="/about" className="btn btn-ghost btn-sm" style={{ color: '#F8F5ED', borderColor: 'rgba(255,255,255,.24)' }}>
              How we protect renters <ArrowRight size={15} />
            </Link>
          </div>
          <div className="grid g3">
            {[
              [
                ShieldCheck,
                'Reviewed listings',
                'Every listing is checked by an administrator before it goes live. Verified landlord badges require ID review.',
              ],
              [
                Lock,
                'Secure Paystack payments',
                'Platform access fees run through Paystack with Mobile Money or card. Always inspect in person before paying rent.',
              ],
              [
                Eye,
                'Transparent pricing',
                'Tenants pay a flat fee for 30 days of search. Landlords pay a flat fee per listing with zero hidden charges.',
              ],
              [
                MapPin,
                'All 16 regions covered',
                'Browse reviewed rental homes across Greater Accra, Ashanti, Western, Northern, Volta, and every Ghana region.',
              ],
              [
                Flag,
                'Report suspicious listings',
                'Every listing includes a direct report action sent straight to our moderation team for fast review.',
              ],
              [
                LifeBuoy,
                'Dedicated Ghana support',
                'Questions about a payment, viewing, or listing? Reach our support desk anytime from Contact.',
              ],
            ].map(([Icon, t, d]: any) => (
              <div
                key={t}
                className="card"
                style={{
                  background: 'rgba(255,255,255,.06)',
                  border: '1px solid rgba(255,255,255,.14)',
                  color: '#fff',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '.55rem',
                }}
              >
                <Icon color="#E5BA58" size={24} />
                <h3 style={{ color: '#fff', margin: '.2rem 0 0' }}>{t}</h3>
                <p style={{ color: 'rgba(248,245,237,.82)', margin: 0 }}>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <ViewingBookingSheet
        property={bookingProp}
        open={Boolean(bookingProp)}
        onClose={() => setBookingProp(null)}
      />
    </>
  )
}

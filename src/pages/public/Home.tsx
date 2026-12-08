import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Calendar,
  Eye,
  Flag,
  HelpCircle,
  LifeBuoy,
  Lock,
  MapPin,
  ShieldCheck,
} from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { CountUp, PropertyCardSkeleton } from '../../components/Common'
import { PropertyCard, toCard } from '../../components/PropertyCard'
import { FlyIn, Stagger3DGrid, Stagger3DItem, Tilt3DCard } from '../../components/Motion3D'
import { ViewingBookingSheet } from '../../components/ViewingBookingSheet'
import { useRegion } from '../../context/RegionContext'
import {
  TENANT_FEE_FALLBACK,
  LANDLORD_FEE_FALLBACK,
} from '../../lib/constants'
import { ghs } from '../../lib/format'
import { useEntitled, useSettings } from '../../lib/hooks'
import { MEDIA, SHOWCASE_PROPERTIES } from '../../lib/media'
import { GettingStarted } from '../../features/tour/GettingStarted'
import { TourLauncher } from '../../features/tour/TourLauncher'
import { TOUR_ANCHORS } from '../../features/tour/anchors'
import type { PropertyCardData } from '../../lib/types'

const SELECT_CARD =
  'id,title,property_type,region,city,neighbourhood,monthly_rent,utilities_note,latitude,longitude,bedrooms,bathrooms,furnished,availability_status,landlord_verified,is_seed,property_images(image_url,is_cover,display_order)'

const container = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } }
const item = {
  hidden: { opacity: 0, y: 28 },
  show: { opacity: 1, y: 0, transition: { duration: 0.48, ease: [0.16, 1, 0.3, 1] } },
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
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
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
    refetchInterval: 45_000,
    refetchOnWindowFocus: true,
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
    refetchInterval: 45_000,
    refetchOnWindowFocus: true,
    queryFn: async () =>
      ((await supabase.rpc('get_property_previews', { p_limit: 6 })).data ?? []) as any[],
  })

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

  return (
    <>
      <section className="hero hero--oval">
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
          <motion.div variants={item} className="lg-search-wrap" data-tour={TOUR_ANCHORS.HOME_HERO_MAP}>
            {/* Dark-Emerald & Gold-Artery Interactive Map Preview Card */}
            <Link
              to={
                selectedRegion
                  ? `/explore?view=map&region=${encodeURIComponent(selectedRegion)}`
                  : '/explore?view=map'
              }
              className="lg-map-preview-card"
            >
              <img
                src={MEDIA.mapPreview}
                alt="Aerial view of modern residential neighbourhoods across Ghana"
                className="lg-map-preview-img"
                referrerPolicy="no-referrer"
              />
              <div className="lg-map-preview-scrim" aria-hidden="true" />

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

      {/* New User Getting Started Checklist & Visual Guide Prompt */}
      <section className="container stack" style={{ paddingTop: '1.65rem', gap: '1rem' }}>
        <GettingStarted />
        <FlyIn direction="up">
          <div
            className="home-guide-strip"
            role="region"
            aria-label="New user platform and booking guide"
            data-tour={TOUR_ANCHORS.HOME_GUIDE_STRIP}
          >
            <div className="home-guide-copy">
              <span className="home-guide-icon" aria-hidden="true">
                <HelpCircle size={22} />
              </span>
              <div>
                <h2 className="home-guide-title">New to ForRent? See how everything works</h2>
                <p className="home-guide-desc">
                  Interactive tour and simple step-by-step guide explaining Home, Saved, AI Chat,
                  Alerts, Profile, and how booking works.
                </p>
              </div>
            </div>
            <div className="home-guide-actions">
              <TourLauncher variant="button" label="Start Interactive Tour" />
              <Link to="/guide" className="btn btn-ghost btn-sm">
                <HelpCircle size={15} />
                <span>Platform Guide</span>
              </Link>
              <Link to="/guide?tab=booking" className="btn btn-ghost btn-sm">
                <Calendar size={15} />
                <span>How Booking Works</span>
              </Link>
            </div>
          </div>
        </FlyIn>
      </section>

      {/* Personalized Location Availability Section (shown only when homes exist) */}
      {selectedRegion && (regionalHomes.isLoading || (regionalHomes.data?.length ?? 0) > 0) && (
        <section className="section container" style={{ paddingTop: '2.25rem', paddingBottom: '1rem' }}>
          <FlyIn direction="up" className="row between" >
            <div className="row between" style={{ width: '100%', marginBottom: '1.35rem', gap: '1rem' }}>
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
          </FlyIn>

          {regionalHomes.isLoading ? (
            <PropertyCardSkeleton count={3} />
          ) : (
            <Stagger3DGrid gridKey={`home-region-${selectedRegion}`} inView>
              {regionalHomes.data!.map((p: any) => (
                <Stagger3DItem key={p.id}>
                  <PropertyCard p={p} onQuickView={handleBookClick} />
                </Stagger3DItem>
              ))}
            </Stagger3DGrid>
          )}
        </section>
      )}

      {/* Featured Properties Across Ghana */}
      <section className="section container" style={{ paddingTop: '2rem' }}>
        <FlyIn direction="up">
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
        </FlyIn>

        <AnimatePresence mode="wait">
          {isConfigured && previews.isLoading ? (
            <PropertyCardSkeleton key="home-feed-skel" count={3} />
          ) : (
            <Stagger3DGrid gridKey="home-feed-cards" inView>
              {featuredList.map((p) => (
                <Stagger3DItem key={p.id}>
                  <PropertyCard p={p} onQuickView={handleBookClick} />
                </Stagger3DItem>
              ))}
            </Stagger3DGrid>
          )}
        </AnimatePresence>
      </section>

      {/* How It Works */}
      <section className="section" style={{ background: 'color-mix(in srgb, var(--bg-subtle) 76%, transparent)' }}>
        <div className="container">
          <FlyIn direction="up">
            <div className="row between" style={{ gap: '1rem', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0 }}>How it works</h2>
              <Link to="/guide" className="btn btn-ghost btn-sm">
                <HelpCircle size={15} />
                <span>Open Visual User &amp; Booking Guide</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </FlyIn>
          <div className="grid g2" style={{ marginTop: '1.5rem' }}>
            <FlyIn direction="left" distance={32}>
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
            </FlyIn>
            <FlyIn direction="right" distance={32} delay={0.08}>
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
            </FlyIn>
          </div>
        </div>
      </section>

      {/* Safety & Trust */}
      <section className="section home-safety-section">
        <div className="container">
          <FlyIn direction="up">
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
          </FlyIn>
          <Stagger3DGrid gridKey="home-safety-grid" className="grid g3" inView>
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
              <Stagger3DItem key={t}>
                <div
                  className="card"
                  style={{
                    color: '#fff',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '.55rem',
                  }}
                >
                  <Icon color="#E5BA58" size={24} />
                  <h3 style={{ color: '#fff', margin: '.2rem 0 0' }}>{t}</h3>
                  <p style={{ color: 'rgba(248,245,237,.84)', margin: 0 }}>{d}</p>
                </div>
              </Stagger3DItem>
            ))}
          </Stagger3DGrid>
        </div>
      </section>

      {bookingProp && (
        <ViewingBookingSheet
          property={bookingProp}
          open={Boolean(bookingProp)}
          onClose={() => setBookingProp(null)}
        />
      )}
    </>
  )
}

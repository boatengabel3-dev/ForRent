import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Search,
  ShieldCheck,
  Lock,
  Eye,
  Flag,
  LifeBuoy,
  ArrowRight,
  Mic,
  Compass,
  Bell,
  Wallet,
  User,
  MessageSquare,
  MapPin,
} from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { CountUp, Empty, PropertyCardSkeleton, Kente } from '../../components/Common'
import { GyeNyameSymbol } from '../../components/PaymentBrandMarks'
import { PropertyCard, toCard } from '../../components/PropertyCard'
import { Stagger3DGrid, Stagger3DItem, Tilt3DCard } from '../../components/Motion3D'
import { AudioTranscribeControl } from '../../components/AudioTranscribeControl'
import { useAccessibility } from '../../context/AccessibilityContext'
import { useRegion } from '../../context/RegionContext'
import { apiJson } from '../../lib/aiClient'
import {
  FEATURED_CITIES,
  PROPERTY_TYPES,
  REGIONS,
  TENANT_FEE_FALLBACK,
  LANDLORD_FEE_FALLBACK,
  typeLabel,
} from '../../lib/constants'
import { ghs } from '../../lib/format'
import { useEntitled, useNotifications, useSettings } from '../../lib/hooks'
import { MEDIA, SHOWCASE_PROPERTIES, getCityImage } from '../../lib/media'

const SELECT_CARD =
  'id,title,property_type,region,city,neighbourhood,monthly_rent,utilities_note,latitude,longitude,bedrooms,bathrooms,furnished,availability_status,landlord_verified,is_seed,property_images(image_url,is_cover,display_order)'

const container = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } }
const item = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } },
}

export default function Home() {
  const nav = useNavigate()
  const { language } = useAccessibility()
  const { selectedRegion, selectRegion } = useRegion()
  const { entitled } = useEntitled()
  const [f, setF] = useState({ region: '', city: '', type: '', max: '' })
  const [voiceText, setVoiceText] = useState('')
  const [voiceBusy, setVoiceBusy] = useState(false)
  const [voiceErr, setVoiceErr] = useState('')
  const [extracted, setExtracted] = useState<Record<string, any> | null>(null)
  const settings = useSettings()
  const notifs = useNotifications()
  const unreadNotifs = (notifs.data ?? []).filter((n: any) => !n.is_read).length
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

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const p = new URLSearchParams()
    const regionVal = f.region || selectedRegion
    if (regionVal) p.set('region', regionVal)
    if (f.city) p.set('city', f.city)
    if (f.type) p.set('type', f.type)
    if (f.max) p.set('max', f.max)
    nav(`/explore?${p}`)
  }

  const runVoiceSearch = async (queryText = voiceText) => {
    const q = queryText.trim()
    if (!q) return
    setVoiceBusy(true)
    setVoiceErr('')
    try {
      const res = await apiJson('/api/ai/voice-search', { body: { query: q, language } })
      setExtracted(res.filters || {})
    } catch (e: any) {
      setVoiceErr(e?.message || 'Could not understand your search right now. Use the filters above.')
    } finally {
      setVoiceBusy(false)
    }
  }

  const applyExtracted = () => {
    if (!extracted) return
    const p = new URLSearchParams()
    if (extracted.city) p.set('city', String(extracted.city))
    if (extracted.region) p.set('region', String(extracted.region))
    if (extracted.neighbourhood) p.set('area', String(extracted.neighbourhood))
    if (extracted.landmarkQuery) p.set('landmark', String(extracted.landmarkQuery))
    if (extracted.property_type) p.set('type', String(extracted.property_type))
    if (extracted.beds) p.set('beds', String(extracted.beds))
    if (extracted.max) p.set('max', String(extracted.max))
    if (extracted.min) p.set('min', String(extracted.min))
    nav(`/explore?${p.toString()}`)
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
        <div className="hero-gye-seal" aria-hidden="true">
          <GyeNyameSymbol className="hero-gye-mark" />
        </div>
        <motion.div
          className="container hero-inner"
          variants={container}
          initial="hidden"
          animate="show"
        >
          <motion.h1 variants={item}>Your Next Home Is Closer Than You Think.</motion.h1>
          <motion.p variants={item} className="lead">
            Discover reviewed rental homes across all 16 regions of Ghana. Connect directly with
            verified property owners with transparent GH₵ fees.
          </motion.p>

          <motion.div variants={item} className="row">
            <Link
              to={selectedRegion ? `/explore?region=${encodeURIComponent(selectedRegion)}` : '/explore'}
              className="btn btn-gold"
            >
              {selectedRegion ? `Explore ${selectedRegion}` : 'Explore Properties'}
            </Link>
            <Link
              to="/signup?role=landlord"
              className="btn btn-ghost"
              style={{ color: '#fff', borderColor: 'rgba(255,255,255,.45)' }}
            >
              List Your Property
            </Link>
          </motion.div>

          <motion.form
            variants={item}
            className="search-panel glass"
            onSubmit={submit}
            aria-label="Search properties"
          >
            <div>
              <label htmlFor="h-region">Region</label>
              <select
                id="h-region"
                className="input"
                value={f.region || selectedRegion}
                onChange={(e) => setF({ ...f, region: e.target.value })}
              >
                <option value="">All 16 Regions</option>
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="h-city">City or town</label>
              <select
                id="h-city"
                className="input"
                value={f.city}
                onChange={(e) => setF({ ...f, city: e.target.value })}
              >
                <option value="">Any city</option>
                {FEATURED_CITIES.map((c) => (
                  <option key={c.city} value={c.city}>
                    {c.city}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="h-type">Property type</label>
              <select
                id="h-type"
                className="input"
                value={f.type}
                onChange={(e) => setF({ ...f, type: e.target.value })}
              >
                <option value="">Any type</option>
                {PROPERTY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="h-max">Max budget (GH₵)</label>
              <select
                id="h-max"
                className="input"
                value={f.max}
                onChange={(e) => setF({ ...f, max: e.target.value })}
              >
                <option value="">Any budget</option>
                {[300, 500, 1000, 2000, 3500, 5000].map((n) => (
                  <option key={n} value={n}>
                    Up to GH₵{n.toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn btn-primary" type="submit">
              <Search size={18} />
              Search
            </button>
          </motion.form>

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
                <div key={l}>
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

      {/* Streamlined Workspace Quick Dock */}
      <section className="container home-quick-wrap" aria-label="Workspace shortcuts">
        <div className="home-quick-hub">
          {[
            {
              to: '/explore',
              Icon: Compass,
              title: 'Explore',
              desc: selectedRegion ? `Homes in ${selectedRegion}` : 'All 16 regions',
            },
            {
              to: '/contact',
              Icon: MessageSquare,
              title: 'Contact',
              desc: 'Ghana support desk',
            },
            {
              to: '/notifications',
              Icon: Bell,
              title: unreadNotifs > 0 ? `Notifications (${unreadNotifs})` : 'Notifications',
              desc: 'Alerts & replies',
            },
            {
              to: '/payments',
              Icon: Wallet,
              title: 'Payment History',
              desc: 'Receipts & Access Pass',
            },
            {
              to: '/settings',
              Icon: User,
              title: 'Profile Settings',
              desc: 'Details, photo & ID',
            },
          ].map(({ to, Icon, title, desc }) => (
            <Link key={to} to={to} className="home-quick-tile">
              <span className="home-quick-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
              <span className="home-quick-copy">
                <strong>{title}</strong>
                <span>{desc}</span>
              </span>
              <ArrowRight size={15} className="home-quick-arrow" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      {/* Personalized Location Availability Section */}
      {selectedRegion && (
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
                className="btn btn-primary btn-sm"
              >
                See all in {selectedRegion}
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {regionalHomes.isLoading ? (
            <PropertyCardSkeleton count={3} />
          ) : (regionalHomes.data?.length ?? 0) > 0 ? (
            <Stagger3DGrid gridKey={`home-region-${selectedRegion}`}>
              {regionalHomes.data!.map((p: any) => (
                <Stagger3DItem key={p.id}>
                  <PropertyCard p={p} />
                </Stagger3DItem>
              ))}
            </Stagger3DGrid>
          ) : (
            <div className="card flat">
              <Empty title={`No active listings in ${selectedRegion} yet`}>
                <p>
                  Landlords haven&apos;t published an active home in {selectedRegion} right now. You
                  can switch to another region or explore homes across all 16 regions below.
                </p>
                <div className="row" style={{ justifyContent: 'center' }}>
                  <Link to="/regions" className="btn btn-primary btn-sm">
                    Choose another region
                  </Link>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => selectRegion('')}
                  >
                    Show all 16 regions
                  </button>
                </div>
              </Empty>
            </div>
          )}
        </section>
      )}

      {/* Voice Search Command Bar */}
      <section className="section container" style={{ paddingTop: '1.5rem', paddingBottom: '1rem' }}>
        <div className="voice-search-bar">
          <div>
            <strong
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '.45rem',
                fontSize: '1.05rem',
                color: 'var(--ink-heading)',
              }}
            >
              <Mic size={18} color="var(--gold-2)" />
              Find a Home by Voice
            </strong>
            <p className="small muted" style={{ margin: '.15rem 0 0' }}>
              Speak or type naturally in English or Ghanaian phrasing (e.g. &ldquo;2-bedroom apartment in East Legon under 2,500 cedis&rdquo;).
            </p>
          </div>

          <div className="voice-search-input-row">
            <input
              className="input"
              placeholder="Say or type: Chamber and hall in Adenta under 1,200 cedis..."
              aria-label="Natural language property search"
              value={voiceText}
              onChange={(e) => setVoiceText(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={voiceBusy || !voiceText.trim()}
              onClick={() => void runVoiceSearch(voiceText)}
            >
              <Search size={15} /> {voiceBusy ? 'Finding…' : 'Understand search'}
            </button>
          </div>

          <AudioTranscribeControl
            label="Speak search request"
            onTranscript={(txt) => {
              setVoiceText(txt)
              void runVoiceSearch(txt)
            }}
          />

          {voiceErr && <div className="alert bad">{voiceErr}</div>}

          {extracted && (
            <div className="alert ok stack" style={{ gap: '.5rem' }}>
              <div className="row between">
                <strong>Review filters before searching</strong>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExtracted(null)}>
                  Clear
                </button>
              </div>
              {extracted.explanation && <span className="small">{extracted.explanation}</span>}
              <div className="chips">
                {extracted.city && <span className="chip">City: {extracted.city}</span>}
                {extracted.region && <span className="chip">Region: {extracted.region}</span>}
                {extracted.neighbourhood && <span className="chip">Area: {extracted.neighbourhood}</span>}
                {extracted.landmarkQuery && <span className="chip">Near: {extracted.landmarkQuery}</span>}
                {extracted.property_type && (
                  <span className="chip">Type: {typeLabel(extracted.property_type)}</span>
                )}
                {extracted.beds ? <span className="chip">{extracted.beds}+ beds</span> : null}
                {extracted.max ? (
                  <span className="chip">Max GH₵{Number(extracted.max).toLocaleString()}</span>
                ) : null}
              </div>
              <button
                type="button"
                className="btn btn-gold btn-sm"
                style={{ justifySelf: 'start' }}
                onClick={applyExtracted}
              >
                Confirm &amp; view matching homes
              </button>
            </div>
          )}
        </div>
      </section>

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
                  <PropertyCard p={p} />
                </Stagger3DItem>
              ))}
            </Stagger3DGrid>
          )}
        </AnimatePresence>
      </section>

      {/* Cities Section */}
      <section className="section" style={{ background: 'var(--cream)' }}>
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
      <section className="section" style={{ background: 'var(--forest)', color: '#F8F5ED' }}>
        <div className="container">
          <h2 style={{ color: '#fff' }}>What we do to keep renting safer</h2>
          <div className="grid g3" style={{ marginTop: '1.5rem' }}>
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
                Flag,
                'Report suspicious listings',
                'Every listing includes a direct report action sent straight to our moderation team.',
              ],
              [
                LifeBuoy,
                'Dedicated Ghana support',
                'Questions about a payment or a listing? Reach us anytime on the Contact page.',
              ],
            ].map(([Icon, t, d]: any) => (
              <div
                key={t}
                className="card"
                style={{
                  background: 'rgba(255,255,255,.06)',
                  border: '1px solid rgba(255,255,255,.12)',
                  color: '#fff',
                }}
              >
                <Icon color="#D4A84F" />
                <h3 style={{ color: '#fff', marginTop: '.6rem' }}>{t}</h3>
                <p style={{ color: 'rgba(248,245,237,.82)', margin: 0 }}>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}

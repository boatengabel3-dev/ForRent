import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { Search, ShieldCheck, Lock, Eye, Flag, LifeBuoy, ArrowRight } from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { CountUp, PropertyCardSkeleton, Kente } from '../../components/Common'
import { PropertyCard } from '../../components/PropertyCard'
import { Tilt3DCard } from '../../components/Motion3D'
import {
  FEATURED_CITIES,
  PROPERTY_TYPES,
  TENANT_FEE_FALLBACK,
  LANDLORD_FEE_FALLBACK,
} from '../../lib/constants'
import { ghs } from '../../lib/format'
import { useSettings } from '../../lib/hooks'
import { MEDIA, SHOWCASE_PROPERTIES, getCityImage } from '../../lib/media'

const container = { hidden: {}, show: { transition: { staggerChildren: 0.12 } } }
const item = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6 } },
}

export default function Home() {
  const nav = useNavigate()
  const [f, setF] = useState({ city: '', type: '', max: '', beds: '' })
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
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v))
    nav(`/explore?${p}`)
  }

  const S = stats.data
  return (
    <>
      <section className="hero">
        <img
          className="hero-img"
          src={MEDIA.heroResidence}
          alt="Modern residential apartments and courtyard in East Legon, Accra"
          referrerPolicy="no-referrer"
        />
        <div className="adinkra" />
        <motion.div
          className="container hero-inner"
          variants={container}
          initial="hidden"
          animate="show"
        >
          <motion.h1 variants={item}>Your Next Home Is Closer Than You Think.</motion.h1>
          <motion.p variants={item} className="lead">
            Discover beautiful rental homes across Ghana. Connect with trusted property owners and
            find a place that feels like home.
          </motion.p>
          <motion.div variants={item} className="row">
            <Link to="/explore" className="btn btn-gold">
              Explore Properties
            </Link>
            <Link
              to="/signup?role=landlord"
              className="btn btn-ghost"
              style={{ color: '#fff', borderColor: 'rgba(255,255,255,.5)' }}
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
              <label htmlFor="h-city">Location</label>
              <select
                id="h-city"
                className="input"
                value={f.city}
                onChange={(e) => setF({ ...f, city: e.target.value })}
              >
                <option value="">Anywhere in Ghana</option>
                {FEATURED_CITIES.map((c) => (
                  <option key={c.city}>{c.city}</option>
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
              <label htmlFor="h-max">Budget (GH₵ / month)</label>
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
            <div>
              <label htmlFor="h-beds">Bedrooms</label>
              <select
                id="h-beds"
                className="input"
                value={f.beds}
                onChange={(e) => setF({ ...f, beds: e.target.value })}
              >
                <option value="">Any</option>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}+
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
                  ['Successful connections', S.connections],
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

      <section className="section container">
        <div className="row between" style={{ marginBottom: '1.5rem' }}>
          <div>
            <h2>Featured properties</h2>
            <p className="muted">
              Browse reviewed rental listings across Ghana.
            </p>
          </div>
          <Link to="/explore" className="btn btn-ghost">
            See all <ArrowRight size={16} />
          </Link>
        </div>

        <AnimatePresence mode="wait">
          {isConfigured && previews.isLoading ? (
            <PropertyCardSkeleton key="home-feed-skel" count={3} />
          ) : (
            <motion.div
              key="home-feed-cards"
              className="grid cards"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              {(previews.data?.length ? previews.data : SHOWCASE_PROPERTIES).map((p) => (
                <PropertyCard key={p.id} p={p} />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <section className="section" style={{ background: 'var(--cream)' }}>
        <div className="container">
          <h2>Find a home by city</h2>
          <p className="muted">Browse verified neighbourhoods across Ghana.</p>
          <div className="loc-grid">
            {FEATURED_CITIES.map((c) => {
              const cnt = countFor(c.city)
              return (
                <Link
                  key={c.city}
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
              )
            })}
          </div>
        </div>
      </section>

      <section className="section container">
        <h2>How it works</h2>
        <div className="grid g2" style={{ marginTop: '1.5rem' }}>
          <Tilt3DCard intensity={5} lift={-4}>
            <div className="card" style={{ height: '100%' }}>
              <h3>For tenants</h3>
              <div className="steps">
                {[
                  'Create an account.',
                  `Unlock property search for ${ghs(tFee)}.`,
                  'Discover properties and connect with landlords.',
                ].map((t, i) => (
                  <div className="step" key={i}>
                    <span className="step-n">{i + 1}</span>
                    <p style={{ margin: 0 }}>{t}</p>
                  </div>
                ))}
              </div>
              <p className="small muted" style={{ marginTop: '1rem' }}>
                Search access lasts 30 days and can be renewed.
              </p>
            </div>
          </Tilt3DCard>
          <Tilt3DCard intensity={5} lift={-4}>
            <div className="card" style={{ height: '100%' }}>
              <h3>For landlords</h3>
              <div className="steps">
                {[
                  'Create a landlord account.',
                  `Submit your property and pay ${ghs(lFee)}.`,
                  'Get approved and connect with tenants.',
                ].map((t, i) => (
                  <div className="step" key={i}>
                    <span className="step-n">{i + 1}</span>
                    <p style={{ margin: 0 }}>{t}</p>
                  </div>
                ))}
              </div>
              <p className="small muted" style={{ marginTop: '1rem' }}>
                The fee is per listing. Every listing is reviewed by an administrator before it goes
                live.
              </p>
            </div>
          </Tilt3DCard>
        </div>
      </section>

      <section className="section" style={{ background: 'var(--forest)', color: '#F8F5ED' }}>
        <div className="container">
          <h2 style={{ color: '#fff' }}>What we do to keep renting safer</h2>
          <div className="grid g3" style={{ marginTop: '1.5rem' }}>
            {[
              [
                ShieldCheck,
                'Reviewed listings',
                'Every listing is checked by an administrator before it is published. The “Verified landlord” badge appears only after an administrator has reviewed that landlord’s identification.',
              ],
              [
                Lock,
                'Secure payments',
                'Payments run through Paystack with card or mobile money. We confirm every payment with Paystack before unlocking anything.',
              ],
              [
                Eye,
                'Transparent pricing',
                'Tenants pay a flat fee for 30 days of search. Landlords pay a flat fee per listing. No hidden charges.',
              ],
              [
                Flag,
                'Report suspicious listings',
                'Every listing has a report button. Reports go straight to our administrators.',
              ],
              [
                LifeBuoy,
                'Dedicated support',
                'Questions about a payment or a listing? Reach us from the Contact page.',
              ],
            ].map(([Icon, t, d]: any) => (
              <motion.div
                key={t}
                whileHover={{ y: -4, rotateX: 3, scale: 1.015 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                style={{
                  padding: '1.2rem',
                  border: '1px solid rgba(255,255,255,.14)',
                  borderRadius: 18,
                  transformPerspective: 900,
                }}
              >
                <Icon color="#D4A84F" />
                <h3 style={{ color: '#fff', marginTop: '.6rem' }}>{t}</h3>
                <p style={{ margin: 0, color: 'rgba(248,245,237,.8)', fontSize: '.92rem' }}>{d}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}

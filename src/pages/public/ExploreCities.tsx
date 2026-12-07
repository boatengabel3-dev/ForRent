import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, MapPin } from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { FEATURED_CITIES } from '../../lib/constants'
import { getCityImage } from '../../lib/media'
import { useAuth } from '../../context/AuthContext'
import { useRegion } from '../../context/RegionContext'
import { FlyIn, Stagger3DGrid, Stagger3DItem, Tilt3DCard } from '../../components/Motion3D'
import { PageMeta } from '../../components/MetadataManager'

export default function ExploreCities() {
  const nav = useNavigate()
  const loc = useLocation() as { state?: { from?: string } }
  const { profile } = useAuth()
  const { selectRegion } = useRegion()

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

  const firstName = profile?.full_name?.trim().split(/\s+/)[0]

  const pickCity = (city: string, region: string) => {
    selectRegion(region)
    nav(`/explore?city=${encodeURIComponent(city)}&region=${encodeURIComponent(region)}`, { replace: true })
  }

  const continueHome = () => {
    selectRegion('')
    const from = loc.state?.from
    if (
      from &&
      from.startsWith('/') &&
      from !== '/explore-cities' &&
      from !== '/regions'
    ) {
      nav(from, { replace: true })
      return
    }
    nav('/home', { replace: true })
  }

  return (
    <div className="container section regions-page">
      <PageMeta
        title="Explore by City – ForRent Ghana"
        description="Browse reviewed neighbourhoods across Ghana or switch between all 16 regions."
      />

      <FlyIn immediate direction="up">
        <header className="regions-page-head">
          <span className="regions-kicker">
            Ghana Cities{firstName ? ` · Akwaaba, ${firstName}` : ''}
          </span>
          <h1 style={{ marginBottom: '.2rem' }}>Explore by city</h1>
          <p className="muted" style={{ maxWidth: '54ch', margin: 0 }}>
            Browse reviewed neighbourhoods across Ghana or switch between all 16 regions.
          </p>
          <div className="row" style={{ gap: '.6rem', marginTop: '.65rem', flexWrap: 'wrap' }}>
            <Link to="/regions" className="btn btn-ghost btn-sm">
              <MapPin size={15} />
              View all 16 regions
            </Link>
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={continueHome}
            >
              Browse all of Ghana
              <ArrowRight size={15} />
            </button>
          </div>
        </header>
      </FlyIn>

      <Stagger3DGrid gridKey="explore-cities" className="loc-grid">
        {FEATURED_CITIES.map((c) => {
          const cnt = countFor(c.city)
          return (
            <Stagger3DItem key={c.city}>
              <Tilt3DCard intensity={6} lift={-4}>
                <button
                  type="button"
                  className="loc-tile"
                  style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => pickCity(c.city, c.region)}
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
                </button>
              </Tilt3DCard>
            </Stagger3DItem>
          )
        })}
      </Stagger3DGrid>
    </div>
  )
}

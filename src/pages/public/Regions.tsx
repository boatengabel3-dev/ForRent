import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Check, Compass, MapPin, Search } from 'lucide-react'
import { GHANA_REGIONS_INFO } from '../../lib/constants'
import { useRegion } from '../../context/RegionContext'
import { useAuth } from '../../context/AuthContext'
import { PageMeta } from '../../components/MetadataManager'

type ZoneFilter = 'All' | 'Coastal' | 'Forest & Middle' | 'Northern'

export default function Regions() {
  const nav = useNavigate()
  const loc = useLocation() as { state?: { from?: string } }
  const { profile } = useAuth()
  const {
    selectedRegion,
    hasChosenRegion,
    regionCounts,
    totalAvailable,
    countsLoading,
    selectRegion,
  } = useRegion()

  const [query, setQuery] = useState('')
  const [zone, setZone] = useState<ZoneFilter>('All')

  const filteredRegions = useMemo(() => {
    const q = query.trim().toLowerCase()
    return GHANA_REGIONS_INFO.filter((r) => {
      if (zone !== 'All' && r.zone !== zone) return false
      if (!q) return true
      return (
        r.name.toLowerCase().includes(q) ||
        r.capital.toLowerCase().includes(q) ||
        r.areas.toLowerCase().includes(q)
      )
    })
  }, [query, zone])

  const finishWithRegion = (regionName: string) => {
    selectRegion(regionName)
    const from = loc.state?.from
    if (from && from.startsWith('/') && from !== '/regions' && from !== '/explore') {
      nav(from, { replace: true })
      return
    }
    if (regionName) {
      nav(`/explore?region=${encodeURIComponent(regionName)}`, { replace: true })
    } else {
      nav('/home', { replace: true })
    }
  }

  return (
    <div className="container section regions-page">
      <PageMeta
        title="Choose Your Region in Ghana – ForRent"
        description="Select one of the 16 regions of Ghana to view available rental homes and apartments near you."
      />

      <header className="regions-page-head">
        <span className="regions-kicker">
          16 Regions of Ghana{profile?.full_name ? ` · Akwaaba, ${profile.full_name.split(/\s+/)[0]}` : ''}
        </span>
        <h1>Choose the region where you are looking for a home</h1>
        <p className="muted" style={{ maxWidth: '58ch', margin: 0 }}>
          {hasChosenRegion
            ? 'Select any of the 16 regions below to update where ForRent searches for rooms, apartments, and houses.'
            : 'Welcome to ForRent. Pick one of the 16 regions of Ghana below so we can tailor rooms, apartments, and houses to your location.'}
        </p>
      </header>

      <div className="regions-toolbar">
        <div className="regions-search-wrap">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="input regions-search-input"
            placeholder="Filter by region, capital, or town (e.g. Ashanti, Tamale, Kasoa)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter the 16 regions of Ghana"
          />
        </div>

        <div className="segmented-tabs regions-zone-tabs" role="group" aria-label="Filter by zone">
          {(['All', 'Coastal', 'Forest & Middle', 'Northern'] as ZoneFilter[]).map((z) => (
            <button
              key={z}
              type="button"
              className={`seg-tab${zone === z ? ' active' : ''}`}
              onClick={() => setZone(z)}
            >
              {z === 'All' ? 'All 16' : z === 'Forest & Middle' ? 'Middle Belt' : z}
            </button>
          ))}
        </div>
      </div>

      {filteredRegions.length > 0 ? (
        <div className="regions-directory-grid" role="list" aria-label="16 Regions of Ghana">
          {filteredRegions.map((reg, index) => {
            const count = regionCounts[reg.name] ?? 0
            const isSelected = selectedRegion === reg.name
            return (
              <button
                key={reg.name}
                type="button"
                role="listitem"
                className={`region-select-card${isSelected ? ' active' : ''}`}
                onClick={() => finishWithRegion(reg.name)}
                aria-pressed={isSelected}
              >
                <div className="region-select-top">
                  <span className="region-select-index">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {isSelected ? (
                    <span className="region-select-check" aria-label="Currently selected">
                      <Check size={14} strokeWidth={2.8} />
                    </span>
                  ) : (
                    <MapPin size={15} className="region-select-pin" aria-hidden="true" />
                  )}
                </div>

                <strong className="region-select-name">{reg.name}</strong>

                <div className="region-select-meta">
                  <span>{reg.capital}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {countsLoading
                      ? 'Checking…'
                      : `${count} ${count === 1 ? 'home' : 'homes'}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{reg.zone === 'Forest & Middle' ? 'Middle Belt' : reg.zone}</span>
                </div>

                <p className="region-select-areas">{reg.areas}</p>
              </button>
            )
          })}
        </div>
      ) : (
        <div className="card flat" style={{ textAlign: 'center', padding: '2.5rem 1.25rem' }}>
          <p style={{ margin: '0 0 .85rem' }}>No Ghanaian region matches &ldquo;{query}&rdquo;.</p>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setQuery('')
              setZone('All')
            }}
          >
            Show all 16 regions
          </button>
        </div>
      )}

      <div className="regions-page-foot">
        <button
          type="button"
          className={`btn btn-sm ${selectedRegion === '' && hasChosenRegion ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => finishWithRegion('')}
        >
          <Compass size={15} />
          Browse all 16 regions ({totalAvailable} listed)
        </button>
        <span className="small muted">
          You can switch your region anytime from Explore or your account menu.
        </span>
      </div>
    </div>
  )
}

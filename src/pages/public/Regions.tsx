import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Compass, Globe, Search } from 'lucide-react'
import { GHANA_REGIONS_INFO } from '../../lib/constants'
import { canonicalRegionName, useRegion } from '../../context/RegionContext'
import { useAuth } from '../../context/AuthContext'
import { PageMeta } from '../../components/MetadataManager'
import { FlyIn, Stagger3DGrid, Stagger3DItem } from '../../components/Motion3D'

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

  const normalizedSelected = canonicalRegionName(selectedRegion)
  const isAllSelected = hasChosenRegion && normalizedSelected === ''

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

  const checkRegion = (regionName: string) => {
    selectRegion(regionName)
  }

  const continueToHomes = (regionOverride?: string) => {
    const target = regionOverride !== undefined ? canonicalRegionName(regionOverride) : normalizedSelected
    selectRegion(target)

    const from = loc.state?.from
    if (from && from.startsWith('/') && from !== '/regions' && from !== '/explore') {
      nav(from, { replace: true })
      return
    }
    if (target) {
      nav(`/explore?region=${encodeURIComponent(target)}`, { replace: true })
    } else {
      nav('/explore?all=1', { replace: true })
    }
  }

  return (
    <div className="container section regions-page">
      <PageMeta
        title="Choose Your Region in Ghana – ForRent"
        description="Select one of the 16 regions of Ghana to view available rental homes and apartments near you."
      />

      <FlyIn immediate direction="up">
        <header className="regions-page-head">
          <span className="regions-kicker">
            16 Regions of Ghana{profile?.full_name ? ` · Akwaaba, ${profile.full_name.split(/\s+/)[0]}` : ''}
          </span>
          <h1>Choose the region where you are looking for a home</h1>
          <p className="muted" style={{ maxWidth: '58ch', margin: 0 }}>
            Tap a region card to check it, or choose all 16 regions, then press Continue to view matching homes.
          </p>
        </header>
      </FlyIn>

      <FlyIn immediate direction="up" delay={0.04}>
        <button
          type="button"
          role="radio"
          aria-checked={isAllSelected}
          className={`region-select-card region-all-card${isAllSelected ? ' active' : ''}`}
          onClick={() => checkRegion('')}
          onDoubleClick={() => continueToHomes('')}
        >
          <div className="region-all-left">
            <span className="region-all-icon" aria-hidden="true">
              <Globe size={20} />
            </span>
            <div>
              <strong className="region-select-name" style={{ display: 'block' }}>
                All 16 Regions across Ghana
              </strong>
              <span className="small muted">
                {countsLoading
                  ? 'Checking available homes…'
                  : `Search across all ${totalAvailable} available reviewed homes nationwide`}
              </span>
            </div>
          </div>
          <div className="region-all-right">
            {isAllSelected && <span className="region-checked-label">Checked</span>}
            <span className={`region-select-box${isAllSelected ? ' checked' : ''}`} aria-hidden="true">
              {isAllSelected && <Check size={14} strokeWidth={3} />}
            </span>
          </div>
        </button>
      </FlyIn>

      <FlyIn immediate direction="up" delay={0.06}>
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
      </FlyIn>

      {filteredRegions.length > 0 ? (
        <Stagger3DGrid
          gridKey={`regions-${zone}-${query}`}
          className="regions-directory-grid"
        >
          {filteredRegions.map((reg, index) => {
            const count = regionCounts[reg.name] ?? 0
            const isSelected = normalizedSelected === reg.name
            return (
              <Stagger3DItem key={reg.name}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`region-select-card${isSelected ? ' active' : ''}`}
                  style={{ width: '100%', height: '100%' }}
                  onClick={() => checkRegion(reg.name)}
                  onDoubleClick={() => continueToHomes(reg.name)}
                >
                  <div className="region-select-top">
                    <span className="region-select-index">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="row" style={{ gap: '.4rem', alignItems: 'center' }}>
                      {isSelected && <span className="region-checked-label">Checked</span>}
                      <span
                        className={`region-select-box${isSelected ? ' checked' : ''}`}
                        aria-hidden="true"
                      >
                        {isSelected && <Check size={14} strokeWidth={3} />}
                      </span>
                    </span>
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
              </Stagger3DItem>
            )
          })}
        </Stagger3DGrid>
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
        <div className="row" style={{ gap: '.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-gold"
            onClick={() => continueToHomes()}
          >
            <Compass size={16} />
            {normalizedSelected
              ? `Continue to ${normalizedSelected} (${regionCounts[normalizedSelected] ?? 0} homes)`
              : `Browse All 16 Regions (${totalAvailable} listed)`}
            <ArrowRight size={16} />
          </button>
          {normalizedSelected && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => continueToHomes('')}
            >
              Show all 16 regions instead
            </button>
          )}
        </div>
        <span className="small muted">
          Tip: double-click any region card to jump straight to homes, or switch regions anytime in Explore.
        </span>
      </div>
    </div>
  )
}

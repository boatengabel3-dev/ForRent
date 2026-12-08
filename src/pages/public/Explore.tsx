import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Compass,
  ExternalLink,
  List,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Mic,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useEntitled } from '../../lib/hooks'
import { useAccessibility } from '../../context/AccessibilityContext'
import { canonicalRegionName, useRegion } from '../../context/RegionContext'
import { apiJson } from '../../lib/aiClient'
import { cityCoordsFor, haversineKm } from '../../lib/format'
import { PropertyCard, toCard } from '../../components/PropertyCard'
import { AudioTranscribeControl } from '../../components/AudioTranscribeControl'
import { Empty, Pager, PropertyCardSkeleton, Skeleton } from '../../components/Common'
import { FlyIn, Stagger3DGrid, Stagger3DItem } from '../../components/Motion3D'
import { ViewingBookingSheet } from '../../components/ViewingBookingSheet'
import { TourLauncher } from '../../features/tour/TourLauncher'
import { TOUR_ANCHORS } from '../../features/tour/anchors'
import { GHANA_LANDMARKS, PROPERTY_TYPES, REGIONS, typeLabel } from '../../lib/constants'
import { SHOWCASE_PROPERTIES } from '../../lib/media'
import type { PropertyCardData } from '../../lib/types'

const ExplorePropertyMap = lazy(() =>
  import('../../components/PropertyMap').then((m) => ({ default: m.ExplorePropertyMap })),
)

const PAGE = 12
const clean = (s: string) => s.replace(/[%,()*]/g, ' ').trim()
const SELECT =
  'id,title,property_type,region,city,neighbourhood,monthly_rent,utilities_note,latitude,longitude,bedrooms,bathrooms,furnished,availability_status,landlord_verified,is_seed,property_images(image_url,is_cover,display_order)'

export default function Explore({ embedded }: { embedded?: boolean }) {
  const nav = useNavigate()
  const { entitled, loading } = useEntitled()
  const { language } = useAccessibility()
  const { selectedRegion, regionCounts, selectRegion } = useRegion()
  const [sp, setSp] = useSearchParams()
  const [page, setPage] = useState(0)
  const [viewMode, setViewMode] = useState<'list' | 'map'>(() =>
    sp.get('view') === 'map' ? 'map' : 'list'
  )
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [showVoice, setShowVoice] = useState(false)
  const [landmarkCenter, setLandmarkCenter] = useState<{
    name: string
    lat: number
    lng: number
  } | null>(null)
  const [radiusKm, setRadiusKm] = useState<string>('')
  const [geoBusy, setGeoBusy] = useState(false)
  const [geoError, setGeoError] = useState('')
  const [areaBriefOpen, setAreaBriefOpen] = useState(false)
  const [areaBriefBusy, setAreaBriefBusy] = useState(false)
  const [areaBriefError, setAreaBriefError] = useState('')
  const [areaBrief, setAreaBrief] = useState<{
    areaName: string
    answer: string
    mapSources: { title: string; uri: string; reviewSnippets?: string[] }[]
    updatedAt?: string
  } | null>(null)
  const [voiceInput, setVoiceInput] = useState('')
  const [voiceBusy, setVoiceBusy] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const [pendingVoiceFilters, setPendingVoiceFilters] = useState<Record<string, any> | null>(null)
  const [bookingProp, setBookingProp] = useState<PropertyCardData | null>(null)

  const canFilterAll = true

  const g = (k: string) => sp.get(k) ?? ''
  const viewingAllGhana = g('all') === '1'
  const effectiveRegion = sp.has('region')
    ? canonicalRegionName(g('region'))
    : !viewingAllGhana && !g('city') && selectedRegion
      ? canonicalRegionName(selectedRegion)
      : ''

  useEffect(() => {
    if (sp.get('view') === 'map') setViewMode('map')
  }, [sp])

  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp)
    v ? n.set(k, v) : n.delete(k)
    if (k === 'region') {
      const canonical = canonicalRegionName(v)
      if (!canonical) {
        n.delete('region')
        n.set('all', '1')
        selectRegion('')
      } else {
        n.set('region', canonical)
        n.delete('all')
        selectRegion(canonical)
      }
    }
    setSp(n, { replace: true })
    setPage(0)
  }

  useEffect(() => {
    const lmParam = g('landmark').trim().toLowerCase()
    if (!lmParam) return
    const matched = GHANA_LANDMARKS.find(
      (l) => l.name.toLowerCase().includes(lmParam) || l.id.toLowerCase().includes(lmParam)
    )
    if (matched) {
      setLandmarkCenter({ name: matched.name, lat: matched.lat, lng: matched.lng })
    }
  }, [sp.get('landmark')])

  const tick = (k: string) => (
    <label className="check">
      <input
        type="checkbox"
        checked={g(k) === '1'}
        disabled={!canFilterAll}
        onChange={(e) => set(k, e.target.checked ? '1' : '')}
      />
      {{
        parking: 'Parking',
        water: 'Water',
        electricity: 'Electricity',
        security: 'Security',
        avail: 'Available now',
      }[k]}
    </label>
  )

  const full = useQuery({
    queryKey: ['search', sp.toString(), effectiveRegion, page],
    enabled: isConfigured && entitled,
    refetchInterval: 45_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      let q = supabase
        .from('properties')
        .select(SELECT, { count: 'exact' })
        .eq('listing_status', 'published')
      if (effectiveRegion) q = q.eq('region', effectiveRegion)
      if (g('city')) q = q.ilike('city', `%${clean(g('city'))}%`)
      if (g('district')) q = q.ilike('district', `%${clean(g('district'))}%`)
      if (g('area')) q = q.ilike('neighbourhood', `%${clean(g('area'))}%`)
      if (g('min')) q = q.gte('monthly_rent', Math.round(Number(g('min')) * 100))
      if (g('max')) q = q.lte('monthly_rent', Math.round(Number(g('max')) * 100))
      if (g('type')) q = q.eq('property_type', g('type'))
      if (g('beds')) q = q.gte('bedrooms', Number(g('beds')))
      if (g('baths')) q = q.gte('bathrooms', Number(g('baths')))
      if (g('furnished')) q = q.eq('furnished', g('furnished'))
      if (g('verified') === '1') q = q.eq('landlord_verified', true)
      for (const k of ['parking', 'water', 'electricity', 'security'])
        if (g(k) === '1') q = q.eq(k, true)
      if (g('avail') === '1') q = q.eq('availability_status', 'available')
      const { data, count, error } = await q
        .order('published_at', { ascending: false })
        .range(page * PAGE, page * PAGE + PAGE - 1)
      if (error) throw error
      return { rows: (data ?? []).map(toCard), count: count ?? 0 }
    },
  })

  const previews = useQuery({
    queryKey: ['previews', 50],
    enabled: isConfigured && !entitled && !loading,
    refetchInterval: 45_000,
    refetchOnWindowFocus: true,
    queryFn: async () =>
      ((await supabase.rpc('get_property_previews', { p_limit: 50 })).data ?? []) as any[],
  })

  const previewSource =
    isConfigured && (previews.data?.length ?? 0) > 0 ? previews.data! : SHOWCASE_PROPERTIES

  const previewRows = useMemo(
    () =>
      previewSource.filter(
        (p: any) =>
          (!g('city') || p.city.toLowerCase().includes(g('city').toLowerCase())) &&
          (!effectiveRegion || canonicalRegionName(p.region) === effectiveRegion) &&
          (!g('district') ||
            String(p.district ?? '')
              .toLowerCase()
              .includes(g('district').toLowerCase())) &&
          (!g('area') ||
            String(p.neighbourhood ?? '')
              .toLowerCase()
              .includes(g('area').toLowerCase())) &&
          (!g('type') || p.property_type === g('type')) &&
          (!g('min') || p.monthly_rent >= Number(g('min')) * 100) &&
          (!g('max') || p.monthly_rent <= Number(g('max')) * 100) &&
          (!g('beds') || p.bedrooms >= Number(g('beds'))) &&
          (!g('baths') || p.bathrooms >= Number(g('baths'))) &&
          (!g('furnished') || p.furnished === g('furnished')) &&
          (g('verified') !== '1' || Boolean(p.landlord_verified)) &&
          (g('parking') !== '1' || Boolean(p.parking)) &&
          (g('water') !== '1' || Boolean(p.water)) &&
          (g('electricity') !== '1' || Boolean(p.electricity)) &&
          (g('security') !== '1' || Boolean(p.security)) &&
          (g('avail') !== '1' || p.availability_status === 'available')
      ),
    [previewSource, sp, effectiveRegion]
  )

  const baseRows = isConfigured && entitled ? full.data?.rows ?? [] : previewRows

  const { rows, distancesById } = useMemo(() => {
    if (!landmarkCenter) {
      return { rows: baseRows as PropertyCardData[], distancesById: {} as Record<string, number> }
    }
    const maxKm = radiusKm ? Number(radiusKm) : 0
    const distMap: Record<string, number> = {}
    const sorted = baseRows
      .map((p: any) => {
        const hasExact =
          p.latitude != null && p.longitude != null && !Number.isNaN(Number(p.latitude))
        const coords = hasExact
          ? { lat: Number(p.latitude), lng: Number(p.longitude) }
          : cityCoordsFor(p.city)
        const dist = coords
          ? haversineKm(coords.lat, coords.lng, landmarkCenter.lat, landmarkCenter.lng)
          : 999
        distMap[p.id] = dist
        return { p, dist }
      })
      .filter((x) => !maxKm || x.dist <= maxKm)
      .sort((a, b) => a.dist - b.dist)
      .map((x) => x.p)
    return { rows: sorted as PropertyCardData[], distancesById: distMap }
  }, [baseRows, landmarkCenter, radiusKm])

  const busy = isConfigured && (loading || (entitled ? full.isLoading : previews.isLoading))

  const advancedCount = [
    effectiveRegion,
    g('district'),
    g('area'),
    g('min'),
    g('baths'),
    g('furnished'),
    g('verified'),
    g('parking'),
    g('water'),
    g('electricity'),
    g('security'),
    g('avail'),
    landmarkCenter?.name || '',
    radiusKm,
  ].filter(Boolean).length

  const activeChips: { key: string; label: string; clear: () => void }[] = []
  if (effectiveRegion) {
    activeChips.push({
      key: 'region',
      label: `Region: ${effectiveRegion}`,
      clear: () => set('region', ''),
    })
  }
  if (g('city'))
    activeChips.push({ key: 'city', label: `City: ${g('city')}`, clear: () => set('city', '') })
  if (g('type'))
    activeChips.push({
      key: 'type',
      label: typeLabel(g('type')),
      clear: () => set('type', ''),
    })
  if (g('max'))
    activeChips.push({
      key: 'max',
      label: `Up to GH₵${Number(g('max')).toLocaleString()}`,
      clear: () => set('max', ''),
    })
  if (g('beds'))
    activeChips.push({ key: 'beds', label: `${g('beds')}+ beds`, clear: () => set('beds', '') })
  if (g('area'))
    activeChips.push({ key: 'area', label: `Area: ${g('area')}`, clear: () => set('area', '') })
  if (g('min'))
    activeChips.push({
      key: 'min',
      label: `Min GH₵${Number(g('min')).toLocaleString()}`,
      clear: () => set('min', ''),
    })
  if (g('baths'))
    activeChips.push({
      key: 'baths',
      label: `${g('baths')}+ baths`,
      clear: () => set('baths', ''),
    })
  if (g('furnished'))
    activeChips.push({
      key: 'furnished',
      label: g('furnished').replace('_', '-'),
      clear: () => set('furnished', ''),
    })
  if (g('verified') === '1')
    activeChips.push({
      key: 'verified',
      label: 'Verified only',
      clear: () => set('verified', ''),
    })
  if (landmarkCenter) {
    activeChips.push({
      key: 'landmark',
      label: radiusKm
        ? `Within ${radiusKm} km of ${landmarkCenter.name}`
        : `Near ${landmarkCenter.name}`,
      clear: () => {
        setLandmarkCenter(null)
        setRadiusKm('')
        set('landmark', '')
      },
    })
  }
  for (const k of ['parking', 'water', 'electricity', 'security', 'avail']) {
    if (g(k) === '1') {
      activeChips.push({
        key: k,
        label: k === 'avail' ? 'Available now' : k[0].toUpperCase() + k.slice(1),
        clear: () => set(k, ''),
      })
    }
  }

  const interpretVoice = async (text = voiceInput) => {
    const q = text.trim()
    if (!q) return
    setVoiceBusy(true)
    setVoiceError('')
    try {
      const res = await apiJson('/api/ai/voice-search', { body: { query: q, language } })
      setPendingVoiceFilters(res.filters || {})
    } catch (e: any) {
      setVoiceError(
        e?.message || 'Could not interpret voice search right now. Use manual filters below.'
      )
    } finally {
      setVoiceBusy(false)
    }
  }

  const applyVoiceFilters = () => {
    if (!pendingVoiceFilters) return
    const next = new URLSearchParams()
    if (pendingVoiceFilters.city) next.set('city', String(pendingVoiceFilters.city))
    if (pendingVoiceFilters.region) next.set('region', String(pendingVoiceFilters.region))
    if (pendingVoiceFilters.neighbourhood)
      next.set('area', String(pendingVoiceFilters.neighbourhood))
    if (pendingVoiceFilters.landmarkQuery)
      next.set('landmark', String(pendingVoiceFilters.landmarkQuery))
    if (pendingVoiceFilters.property_type)
      next.set('type', String(pendingVoiceFilters.property_type))
    if (pendingVoiceFilters.beds) next.set('beds', String(pendingVoiceFilters.beds))
    if (pendingVoiceFilters.baths) next.set('baths', String(pendingVoiceFilters.baths))
    if (pendingVoiceFilters.min) next.set('min', String(pendingVoiceFilters.min))
    if (pendingVoiceFilters.max) next.set('max', String(pendingVoiceFilters.max))
    if (pendingVoiceFilters.parking) next.set('parking', '1')
    if (pendingVoiceFilters.water) next.set('water', '1')
    if (pendingVoiceFilters.electricity) next.set('electricity', '1')
    if (pendingVoiceFilters.security) next.set('security', '1')
    setSp(next, { replace: true })
    setPage(0)
    setPendingVoiceFilters(null)
  }

  const resetAllFilters = () => {
    setSp(selectedRegion ? { all: '1' } : {}, { replace: true })
    setLandmarkCenter(null)
    setRadiusKm('')
    setPendingVoiceFilters(null)
    setPage(0)
  }

  const totalMatches = isConfigured && entitled ? full.data?.count ?? rows.length : rows.length
  const effectiveRegionCount = effectiveRegion
    ? regionCounts[effectiveRegion] ?? totalMatches
    : totalMatches

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoError('Location services are not supported in this browser.')
      return
    }
    setGeoBusy(true)
    setGeoError('')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false)
        setLandmarkCenter({
          name: 'My Current Location',
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        })
      },
      (err) => {
        setGeoBusy(false)
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Enable browser location or choose a landmark.'
            : 'Could not detect your current GPS position right now.'
        )
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
    )
  }

  const loadLiveAreaBrief = async (forceRefresh = false) => {
    if (areaBriefOpen && !forceRefresh) {
      setAreaBriefOpen(false)
      return
    }
    setAreaBriefOpen(true)
    setAreaBriefBusy(true)
    setAreaBriefError('')
    const focusName =
      (landmarkCenter && landmarkCenter.name !== 'My Current Location' ? landmarkCenter.name : '') ||
      [g('area'), g('city'), effectiveRegion].filter(Boolean).join(', ') ||
      'Accra, Ghana'
    const coords =
      landmarkCenter ?? (g('city') ? cityCoordsFor(g('city')) : null) ?? { lat: 5.6037, lng: -0.187 }
    try {
      const res = await apiJson('/api/ai/maps-assistant', {
        body: {
          prompt: `Provide a live neighbourhood, transport, road corridor, market, clinic and safety briefing around ${focusName} for renters in Ghana.`,
          areaLabel: focusName,
          mode: 'pulse',
          latitude: coords.lat,
          longitude: coords.lng,
        },
      })
      setAreaBrief({
        areaName: focusName,
        answer: res.answer,
        mapSources: res.mapSources || [],
        updatedAt: res.updatedAt,
      })
    } catch (e: any) {
      setAreaBriefError(e?.message || 'Could not fetch live Google Maps area brief.')
    } finally {
      setAreaBriefBusy(false)
    }
  }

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

  const body = (
    <>
      {!embedded && (
        <nav className="crumb-bar" aria-label="Breadcrumb">
          <Link to="/home">Home</Link>
          <span aria-hidden="true">/</span>
          <span>Explore Properties</span>
        </nav>
      )}

      <FlyIn immediate direction="up">
        <div className="row between" style={{ marginBottom: '1rem', gap: '.75rem' }}>
          <div>
            <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.55rem)', marginBottom: '.2rem' }}>
              {embedded ? 'Find a house' : 'Explore properties'}
            </h1>
            <p className="muted" style={{ margin: 0 }}>
              {busy
                ? 'Loading homes…'
                : `${totalMatches} reviewed rental ${totalMatches === 1 ? 'home' : 'homes'} ${
                    effectiveRegion ? `in ${effectiveRegion}` : 'across all 16 regions of Ghana'
                  }`}
            </p>
          </div>

          <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
            <TourLauncher variant="icon" tourId="explore_filters" label="Filters tour" />
            <div
              className="segmented-tabs"
              role="group"
              aria-label="Switch result layout"
              data-tour={TOUR_ANCHORS.EXPLORE_MAP_BTN}
            >
              <button
                type="button"
                className={`seg-tab${viewMode === 'list' ? ' active' : ''}`}
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
              >
                <List size={15} /> List
              </button>
              <button
                type="button"
                className={`seg-tab${viewMode === 'map' ? ' active' : ''}`}
                onClick={() => setViewMode('map')}
                aria-pressed={viewMode === 'map'}
              >
                <MapIcon size={15} /> Map
              </button>
            </div>
          </div>
        </div>
      </FlyIn>

      {/* Quick Horizontal Pill Filters */}
      <div
        className="filter-pills-row"
        style={{ marginBottom: '.85rem' }}
        data-tour={TOUR_ANCHORS.EXPLORE_PILLS}
      >
        <button
          type="button"
          className={`filter-pill${g('verified') === '1' ? ' active' : ''}`}
          onClick={() => set('verified', g('verified') === '1' ? '' : '1')}
        >
          <ShieldCheck size={14} color="#8EF0BE" /> Verified
        </button>
        <button
          type="button"
          className={`filter-pill${g('max') === '2000' ? ' active' : ''}`}
          onClick={() => set('max', g('max') === '2000' ? '' : '2000')}
        >
          Under GH₵2,000
        </button>
        <button
          type="button"
          className={`filter-pill${g('type') === 'chamber_hall_self_contained' ? ' active' : ''}`}
          onClick={() =>
            set(
              'type',
              g('type') === 'chamber_hall_self_contained' ? '' : 'chamber_hall_self_contained'
            )
          }
        >
          Chamber &amp; Hall
        </button>
        <button
          type="button"
          className={`filter-pill${g('type') === 'one_bedroom' ? ' active' : ''}`}
          onClick={() => set('type', g('type') === 'one_bedroom' ? '' : 'one_bedroom')}
        >
          1-Bed
        </button>
        <button
          type="button"
          className={`filter-pill${g('type') === 'two_bedroom' ? ' active' : ''}`}
          onClick={() => set('type', g('type') === 'two_bedroom' ? '' : 'two_bedroom')}
        >
          2-Bed
        </button>
        <button
          type="button"
          className={`filter-pill${g('furnished') === 'furnished' ? ' active' : ''}`}
          onClick={() => set('furnished', g('furnished') === 'furnished' ? '' : 'furnished')}
        >
          Furnished
        </button>
      </div>

      <div className="explore-region-banner" data-tour={TOUR_ANCHORS.EXPLORE_REGION}>
        <div className="row" style={{ gap: '.55rem' }}>
          <MapPin size={16} color="var(--gold-2)" aria-hidden="true" />
          <span className="small">
            {landmarkCenter ? (
              <>
                Distance from <strong>{landmarkCenter.name}</strong>
                {radiusKm ? ` · within ${radiusKm} km` : ' · sorted nearest first'}
              </>
            ) : effectiveRegion ? (
              <>
                Location: <strong>{effectiveRegion}</strong> · {effectiveRegionCount}{' '}
                {effectiveRegionCount === 1 ? 'home' : 'homes'} listed
              </>
            ) : (
              <>Showing all 16 regions of Ghana</>
            )}
          </span>
        </div>
        <div className="row" style={{ gap: '.45rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${landmarkCenter?.name === 'My Current Location' ? 'btn-gold' : 'btn-primary'}`}
            disabled={geoBusy}
            onClick={handleUseMyLocation}
          >
            <LocateFixed size={14} />
            <span>{geoBusy ? 'Locating…' : 'Near My Location'}</span>
          </button>
          <button
            type="button"
            className={`btn btn-sm ${areaBriefOpen ? 'btn-gold' : 'btn-ghost'}`}
            onClick={() => void loadLiveAreaBrief(false)}
          >
            <Compass size={14} />
            <span>Live Area Brief</span>
          </button>
          <Link to="/regions" className="btn btn-ghost btn-sm">
            {effectiveRegion || selectedRegion ? 'Change region' : 'All 16 regions'}
          </Link>
          {effectiveRegion ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('region', '')}>
              View all 16 regions
            </button>
          ) : (
            selectedRegion && (
              <button
                type="button"
                className="btn btn-gold btn-sm"
                onClick={() => set('region', selectedRegion)}
              >
                Use my region ({selectedRegion})
              </button>
            )
          )}
        </div>
      </div>

      {geoError && (
        <div className="alert bad" style={{ marginBottom: '.85rem' }}>
          {geoError}
        </div>
      )}

      {areaBriefOpen && (
        <div className="card flat stack" style={{ marginBottom: '1rem', gap: '.65rem' }}>
          <div className="row between" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: '.45rem' }}>
              <Compass size={16} color="var(--gold-2)" />
              Real-Time Google Maps Area Brief
              {areaBrief?.areaName ? ` · ${areaBrief.areaName}` : ''}
            </strong>
            <div className="row" style={{ gap: '.4rem' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={areaBriefBusy}
                onClick={() => void loadLiveAreaBrief(true)}
              >
                Refresh live
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setAreaBriefOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
          {areaBriefBusy && <p className="small muted" style={{ margin: 0 }}>Checking Google Maps area intelligence…</p>}
          {areaBriefError && <div className="alert bad">{areaBriefError}</div>}
          {areaBrief && (
            <>
              <div className="small" style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>
                {areaBrief.answer}
              </div>
              {areaBrief.mapSources.length > 0 && (
                <div className="gmp-sources-grid">
                  {areaBrief.mapSources.map((src, idx) => (
                    <a
                      key={`${src.uri}-${idx}`}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="gmp-source-card"
                    >
                      <strong>
                        <MapPin size={13} /> {src.title}
                      </strong>
                      {src.reviewSnippets?.[0] && (
                        <span className="small muted">{src.reviewSnippets[0]}</span>
                      )}
                      <span className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}>
                        Open on Google Maps <ExternalLink size={11} />
                      </span>
                    </a>
                  ))}
                </div>
              )}
              <span className="hint">
                Grounded via Google Maps
                {areaBrief.updatedAt
                  ? ` · Updated ${new Date(areaBrief.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : ''}
              </span>
            </>
          )}
        </div>
      )}

      {/* Primary compact search bar */}
      <div
        className="explore-toolbar glass"
        role="search"
        aria-label="Search and filter properties"
        data-tour={TOUR_ANCHORS.EXPLORE_SEARCH}
      >
        <div className="explore-primary-row">
          <input
            className="input"
            placeholder="City or town (e.g. Accra, Kumasi)"
            value={g('city')}
            onChange={(e) => set('city', e.target.value)}
            aria-label="City or town"
          />
          <select
            className="input"
            value={g('type')}
            onChange={(e) => set('type', e.target.value)}
            aria-label="Property type"
          >
            <option value="">Any type</option>
            {PROPERTY_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <input
            className="input"
            type="number"
            min={0}
            placeholder="Max rent (GH₵)"
            value={g('max')}
            onChange={(e) => set('max', e.target.value)}
            aria-label="Maximum rent"
          />
          <select
            className="input"
            value={g('beds')}
            onChange={(e) => set('beds', e.target.value)}
            aria-label="Bedrooms"
          >
            <option value="">Any beds</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}+ beds
              </option>
            ))}
          </select>

          <div className="explore-tool-btns" data-tour={TOUR_ANCHORS.EXPLORE_FILTERS}>
            <button
              type="button"
              className={`btn btn-sm ${showAdvanced ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
            >
              <SlidersHorizontal size={15} />
              <span>Filters{advancedCount > 0 ? ` (${advancedCount})` : ''}</span>
            </button>
            <button
              type="button"
              className={`btn btn-sm ${showVoice ? 'btn-gold' : 'btn-ghost'}`}
              onClick={() => setShowVoice((v) => !v)}
              aria-expanded={showVoice}
            >
              <Mic size={15} />
              <span>Voice</span>
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showVoice && (
            <motion.div
              className="explore-drawer-section"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="voice-search-input-row">
                <Mic size={17} color="var(--gold-2)" aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Speak or type: 2-bedroom apartment near Legon under 2,500 cedis"
                  aria-label="Find a home by voice or natural phrase"
                  value={voiceInput}
                  onChange={(e) => setVoiceInput(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={voiceBusy || !voiceInput.trim()}
                  onClick={() => void interpretVoice(voiceInput)}
                >
                  <Search size={14} /> {voiceBusy ? 'Extracting…' : 'Interpret'}
                </button>
              </div>
              <div style={{ marginTop: '.55rem' }}>
                <AudioTranscribeControl
                  label="Speak search request"
                  compact
                  onTranscript={(txt) => {
                    setVoiceInput(txt)
                    void interpretVoice(txt)
                  }}
                />
              </div>
              {voiceError && (
                <div className="alert bad" style={{ marginTop: '.6rem' }}>
                  {voiceError}
                </div>
              )}
              {pendingVoiceFilters && (
                <div className="alert ok stack" style={{ gap: '.45rem', marginTop: '.6rem' }}>
                  <div className="row between">
                    <strong>Confirm voice filters before searching</strong>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setPendingVoiceFilters(null)}
                    >
                      Dismiss
                    </button>
                  </div>
                  {pendingVoiceFilters.explanation && (
                    <span className="small">{pendingVoiceFilters.explanation}</span>
                  )}
                  <div className="chips">
                    {pendingVoiceFilters.city && (
                      <span className="chip">City: {pendingVoiceFilters.city}</span>
                    )}
                    {pendingVoiceFilters.neighbourhood && (
                      <span className="chip">Area: {pendingVoiceFilters.neighbourhood}</span>
                    )}
                    {pendingVoiceFilters.landmarkQuery && (
                      <span className="chip">Near: {pendingVoiceFilters.landmarkQuery}</span>
                    )}
                    {pendingVoiceFilters.property_type && (
                      <span className="chip">
                        Type: {typeLabel(pendingVoiceFilters.property_type)}
                      </span>
                    )}
                    {pendingVoiceFilters.beds ? (
                      <span className="chip">{pendingVoiceFilters.beds}+ beds</span>
                    ) : null}
                    {pendingVoiceFilters.max ? (
                      <span className="chip">
                        Max GH₵{Number(pendingVoiceFilters.max).toLocaleString()}
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="btn btn-gold btn-sm"
                    style={{ justifySelf: 'start' }}
                    onClick={applyVoiceFilters}
                  >
                    Apply filters
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {showAdvanced && (
            <motion.div
              className="explore-drawer-section"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
            >
              <div className="explore-advanced-grid">
                <select
                  className="input"
                  disabled={!canFilterAll}
                  value={effectiveRegion}
                  onChange={(e) => set('region', e.target.value)}
                  aria-label="Region"
                >
                  <option value="">All 16 regions</option>
                  {REGIONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
                <input
                  className="input"
                  disabled={!canFilterAll}
                  placeholder="District"
                  value={g('district')}
                  onChange={(e) => set('district', e.target.value)}
                  aria-label="District"
                />
                <input
                  className="input"
                  disabled={!canFilterAll}
                  placeholder="Neighbourhood"
                  value={g('area')}
                  onChange={(e) => set('area', e.target.value)}
                  aria-label="Neighbourhood"
                />
                <input
                  className="input"
                  disabled={!canFilterAll}
                  type="number"
                  min={0}
                  placeholder="Min rent (GH₵)"
                  value={g('min')}
                  onChange={(e) => set('min', e.target.value)}
                  aria-label="Minimum rent"
                />
                <select
                  className="input"
                  disabled={!canFilterAll}
                  value={g('baths')}
                  onChange={(e) => set('baths', e.target.value)}
                  aria-label="Bathrooms"
                >
                  <option value="">Any bathrooms</option>
                  {[1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {n}+ bathrooms
                    </option>
                  ))}
                </select>
                <select
                  className="input"
                  disabled={!canFilterAll}
                  value={g('furnished')}
                  onChange={(e) => set('furnished', e.target.value)}
                  aria-label="Furnishing"
                >
                  <option value="">Any furnishing</option>
                  <option value="unfurnished">Unfurnished</option>
                  <option value="semi_furnished">Semi-furnished</option>
                  <option value="furnished">Furnished</option>
                </select>
                <select
                  className="input"
                  aria-label="Near Ghanaian landmark"
                  value={landmarkCenter?.name || ''}
                  onChange={(e) => {
                    const lm = GHANA_LANDMARKS.find((x) => x.name === e.target.value)
                    setLandmarkCenter(lm ? { name: lm.name, lat: lm.lat, lng: lm.lng } : null)
                  }}
                >
                  <option value="">Any Ghanaian landmark</option>
                  {GHANA_LANDMARKS.map((lm) => (
                    <option key={lm.id} value={lm.name}>
                      Near {lm.name}
                    </option>
                  ))}
                </select>
                {landmarkCenter && (
                  <select
                    className="input"
                    aria-label="Maximum distance from landmark"
                    value={radiusKm}
                    onChange={(e) => setRadiusKm(e.target.value)}
                  >
                    <option value="">Any distance</option>
                    <option value="5">Within 5 km</option>
                    <option value="10">Within 10 km</option>
                    <option value="20">Within 20 km</option>
                  </select>
                )}
              </div>

              <div className="explore-checks-row">
                {tick('parking')}
                {tick('water')}
                {tick('electricity')}
                {tick('security')}
                {tick('avail')}
                <button type="button" className="btn btn-ghost btn-sm" onClick={resetAllFilters}>
                  Reset all
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {activeChips.length > 0 && (
          <div className="explore-active-chips">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                className="filter-chip-btn"
                onClick={chip.clear}
              >
                <span>{chip.label}</span>
                <X size={13} />
              </button>
            ))}
            <button type="button" className="filter-clear-link" onClick={resetAllFilters}>
              Clear all
            </button>
          </div>
        )}
      </div>

      <div style={{ marginTop: '1.5rem' }} data-tour={TOUR_ANCHORS.EXPLORE_RESULTS}>
        {viewMode === 'map' && !busy && (
          <div style={{ marginBottom: '1.5rem' }}>
            <Suspense fallback={<Skeleton height={420} />}>
              <ExplorePropertyMap
                properties={rows}
                landmarkCenter={landmarkCenter}
                onLandmarkChange={setLandmarkCenter}
                onBookViewing={handleBookClick}
                onUseMyLocation={handleUseMyLocation}
                geoBusy={geoBusy}
                geoError={geoError}
              />
            </Suspense>
          </div>
        )}

        <AnimatePresence mode="wait">
          {busy ? (
            <PropertyCardSkeleton key="explore-skel" count={6} />
          ) : rows.length ? (
            <Stagger3DGrid
              gridKey={`explore-grid-${page}-${sp.toString()}-${landmarkCenter?.name || ''}-${radiusKm}`}
            >
              {rows.map((p: any, idx: number) => (
                <Stagger3DItem key={p.id}>
                  <PropertyCard
                    p={p}
                    distanceKm={distancesById[p.id]}
                    onQuickView={handleBookClick}
                    dataTour={idx === 0 ? TOUR_ANCHORS.PROPERTY_CARD : undefined}
                  />
                </Stagger3DItem>
              ))}
            </Stagger3DGrid>
          ) : (
            <motion.div
              key="explore-empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <Empty title="No properties match these filters">
                <p>
                  No active listings currently match that exact combination. Broaden your budget,
                  area, or radius.
                </p>
                <button type="button" className="btn btn-gold btn-sm" onClick={resetAllFilters}>
                  Broaden search (reset all filters)
                </button>
              </Empty>
            </motion.div>
          )}
        </AnimatePresence>
        {isConfigured && entitled && (full.data?.count ?? 0) > PAGE && (
          <Pager page={page} setPage={setPage} total={full.data!.count} size={PAGE} />
        )}
        {full.isError && (
          <div className="alert bad">Could not load properties. Please try again.</div>
        )}
      </div>

      {bookingProp && (
        <ViewingBookingSheet
          property={bookingProp}
          open={Boolean(bookingProp)}
          onClose={() => setBookingProp(null)}
        />
      )}
    </>
  )
  return embedded ? body : <div className="container section">{body}</div>
}

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { List, Map as MapIcon, Mic, Search } from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useEntitled } from '../../lib/hooks'
import { useAccessibility } from '../../context/AccessibilityContext'
import { apiJson } from '../../lib/aiClient'
import { haversineKm } from '../../lib/format'
import { PropertyCard, toCard } from '../../components/PropertyCard'
import { AudioTranscribeControl } from '../../components/AudioTranscribeControl'
import { ExplorePropertyMap, cityCoordsFor } from '../../components/PropertyMap'
import { Empty, Pager, PropertyCardSkeleton } from '../../components/Common'
import { GHANA_LANDMARKS, PROPERTY_TYPES, REGIONS, typeLabel } from '../../lib/constants'
import { SHOWCASE_PROPERTIES } from '../../lib/media'

const PAGE = 12
const clean = (s: string) => s.replace(/[%,()*]/g, ' ').trim()
const SELECT =
  'id,title,property_type,region,city,neighbourhood,monthly_rent,utilities_note,latitude,longitude,bedrooms,bathrooms,furnished,availability_status,landlord_verified,is_seed,property_images(image_url,is_cover,display_order)'

export default function Explore({ embedded }: { embedded?: boolean }) {
  const { entitled, loading } = useEntitled()
  const { language } = useAccessibility()
  const [sp, setSp] = useSearchParams()
  const [page, setPage] = useState(0)
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list')
  const [landmarkCenter, setLandmarkCenter] = useState<{ name: string; lat: number; lng: number } | null>(null)
  const [radiusKm, setRadiusKm] = useState<string>('')
  const [voiceInput, setVoiceInput] = useState('')
  const [voiceBusy, setVoiceBusy] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const [pendingVoiceFilters, setPendingVoiceFilters] = useState<Record<string, any> | null>(null)

  const canFilterAll = entitled || !isConfigured

  const g = (k: string) => sp.get(k) ?? ''
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp)
    v ? n.set(k, v) : n.delete(k)
    setSp(n, { replace: true })
    setPage(0)
  }

  // Sync URL ?landmark=... parameter to Ghanaian landmark coordinates if matched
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
    queryKey: ['search', sp.toString(), page],
    enabled: isConfigured && entitled,
    queryFn: async () => {
      let q = supabase.from('properties').select(SELECT, { count: 'exact' }).eq('listing_status', 'published')
      if (g('region')) q = q.eq('region', g('region'))
      if (g('city')) q = q.ilike('city', `%${clean(g('city'))}%`)
      if (g('district')) q = q.ilike('district', `%${clean(g('district'))}%`)
      if (g('area')) q = q.ilike('neighbourhood', `%${clean(g('area'))}%`)
      if (g('min')) q = q.gte('monthly_rent', Math.round(Number(g('min')) * 100))
      if (g('max')) q = q.lte('monthly_rent', Math.round(Number(g('max')) * 100))
      if (g('type')) q = q.eq('property_type', g('type'))
      if (g('beds')) q = q.gte('bedrooms', Number(g('beds')))
      if (g('baths')) q = q.gte('bathrooms', Number(g('baths')))
      if (g('furnished')) q = q.eq('furnished', g('furnished'))
      for (const k of ['parking', 'water', 'electricity', 'security']) if (g(k) === '1') q = q.eq(k, true)
      if (g('avail') === '1') q = q.eq('availability_status', 'available')
      const { data, count, error } = await q.order('published_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
      if (error) throw error
      return { rows: (data ?? []).map(toCard), count: count ?? 0 }
    },
  })

  const previews = useQuery({
    queryKey: ['previews', 12],
    enabled: isConfigured && !entitled && !loading,
    queryFn: async () => ((await supabase.rpc('get_property_previews', { p_limit: 12 })).data ?? []) as any[],
  })

  const previewSource = isConfigured && (previews.data?.length ?? 0) > 0 ? previews.data! : SHOWCASE_PROPERTIES

  const previewRows = useMemo(
    () =>
      previewSource.filter(
        (p: any) =>
          (!g('city') || p.city.toLowerCase().includes(g('city').toLowerCase())) &&
          (!g('region') || p.region === g('region')) &&
          (!g('district') || String(p.district ?? '').toLowerCase().includes(g('district').toLowerCase())) &&
          (!g('area') || String(p.neighbourhood ?? '').toLowerCase().includes(g('area').toLowerCase())) &&
          (!g('type') || p.property_type === g('type')) &&
          (!g('min') || p.monthly_rent >= Number(g('min')) * 100) &&
          (!g('max') || p.monthly_rent <= Number(g('max')) * 100) &&
          (!g('beds') || p.bedrooms >= Number(g('beds'))) &&
          (!g('baths') || p.bathrooms >= Number(g('baths'))) &&
          (!g('furnished') || p.furnished === g('furnished')) &&
          (g('parking') !== '1' || Boolean(p.parking)) &&
          (g('water') !== '1' || Boolean(p.water)) &&
          (g('electricity') !== '1' || Boolean(p.electricity)) &&
          (g('security') !== '1' || Boolean(p.security)) &&
          (g('avail') !== '1' || p.availability_status === 'available')
      ),
    [previewSource, sp]
  )

  const baseRows = isConfigured && entitled ? full.data?.rows ?? [] : previewRows

  const rows = useMemo(() => {
    if (!landmarkCenter) return baseRows
    const maxKm = radiusKm ? Number(radiusKm) : 0
    return baseRows
      .map((p: any) => {
        const hasExact = p.latitude != null && p.longitude != null && !Number.isNaN(Number(p.latitude))
        const coords = hasExact ? { lat: Number(p.latitude), lng: Number(p.longitude) } : cityCoordsFor(p.city)
        const dist = coords ? haversineKm(coords.lat, coords.lng, landmarkCenter.lat, landmarkCenter.lng) : 999
        return { p, dist }
      })
      .filter((x) => !maxKm || x.dist <= maxKm)
      .sort((a, b) => a.dist - b.dist)
      .map((x) => x.p)
  }, [baseRows, landmarkCenter, radiusKm])

  const busy = isConfigured && (loading || (entitled ? full.isLoading : previews.isLoading))

  const interpretVoice = async (text = voiceInput) => {
    const q = text.trim()
    if (!q) return
    setVoiceBusy(true)
    setVoiceError('')
    try {
      const res = await apiJson('/api/ai/voice-search', { body: { query: q, language } })
      setPendingVoiceFilters(res.filters || {})
    } catch (e: any) {
      setVoiceError(e?.message || 'Could not interpret voice search right now. Use manual filters below.')
    } finally {
      setVoiceBusy(false)
    }
  }

  const applyVoiceFilters = () => {
    if (!pendingVoiceFilters) return
    const next = new URLSearchParams()
    if (pendingVoiceFilters.city) next.set('city', String(pendingVoiceFilters.city))
    if (pendingVoiceFilters.region) next.set('region', String(pendingVoiceFilters.region))
    if (pendingVoiceFilters.neighbourhood) next.set('area', String(pendingVoiceFilters.neighbourhood))
    if (pendingVoiceFilters.landmarkQuery) next.set('landmark', String(pendingVoiceFilters.landmarkQuery))
    if (pendingVoiceFilters.property_type) next.set('type', String(pendingVoiceFilters.property_type))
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
    setSp({})
    setLandmarkCenter(null)
    setRadiusKm('')
    setPendingVoiceFilters(null)
    setPage(0)
  }

  const body = (
    <>
      <div className="row between" style={{ marginBottom: '1rem' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.6rem)', marginBottom: '.2rem' }}>
            {embedded ? 'Find a house' : 'Explore properties'}
          </h1>
          <p className="muted" style={{ margin: 0 }}>
            Browse, speak, and filter reviewed rental homes across Ghana.
          </p>
        </div>
        <div className="row" role="group" aria-label="Switch result layout">
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setViewMode('list')}
            aria-pressed={viewMode === 'list'}
          >
            <List size={15} /> List view
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'map' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setViewMode('map')}
            aria-pressed={viewMode === 'map'}
          >
            <MapIcon size={15} /> Map view
          </button>
        </div>
      </div>

      {/* Find a Home by Voice */}
      <div className="voice-search-bar" style={{ marginBottom: '1rem' }}>
        <div className="voice-search-input-row">
          <Mic size={18} color="var(--gold-2)" aria-hidden="true" />
          <input
            className="input"
            placeholder="Find a Home by Voice: e.g. 2-bedroom apartment near Legon under 2,500 cedis"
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

        <AudioTranscribeControl
          label="Speak search request"
          compact
          onTranscript={(txt) => {
            setVoiceInput(txt)
            void interpretVoice(txt)
          }}
        />

        {voiceError && <div className="alert bad">{voiceError}</div>}

        {pendingVoiceFilters && (
          <div className="alert ok stack" style={{ gap: '.45rem' }}>
            <div className="row between">
              <strong>Confirm voice filters before searching</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPendingVoiceFilters(null)}>
                Dismiss
              </button>
            </div>
            {pendingVoiceFilters.explanation && <span className="small">{pendingVoiceFilters.explanation}</span>}
            <div className="chips">
              {pendingVoiceFilters.city && <span className="chip">City: {pendingVoiceFilters.city}</span>}
              {pendingVoiceFilters.neighbourhood && <span className="chip">Area: {pendingVoiceFilters.neighbourhood}</span>}
              {pendingVoiceFilters.landmarkQuery && <span className="chip">Near: {pendingVoiceFilters.landmarkQuery}</span>}
              {pendingVoiceFilters.property_type && (
                <span className="chip">Type: {typeLabel(pendingVoiceFilters.property_type)}</span>
              )}
              {pendingVoiceFilters.beds ? <span className="chip">{pendingVoiceFilters.beds}+ beds</span> : null}
              {pendingVoiceFilters.max ? (
                <span className="chip">Max GH₵{Number(pendingVoiceFilters.max).toLocaleString()}</span>
              ) : null}
            </div>
            <button type="button" className="btn btn-gold btn-sm" style={{ justifySelf: 'start' }} onClick={applyVoiceFilters}>
              Apply filters
            </button>
          </div>
        )}
      </div>

      <div className="filters glass" role="search" aria-label="Filter properties">
        <input className="input" placeholder="City or town" value={g('city')} onChange={(e) => set('city', e.target.value)} aria-label="City" />
        <select className="input" value={g('type')} onChange={(e) => set('type', e.target.value)} aria-label="Property type">
          <option value="">Any type</option>
          {PROPERTY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <input className="input" type="number" min={0} placeholder="Max rent (GH₵)" value={g('max')} onChange={(e) => set('max', e.target.value)} aria-label="Maximum rent" />
        <select className="input" value={g('beds')} onChange={(e) => set('beds', e.target.value)} aria-label="Bedrooms">
          <option value="">Any bedrooms</option>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}+ bedrooms</option>)}
        </select>
        <select className="input" disabled={!canFilterAll} value={g('region')} onChange={(e) => set('region', e.target.value)} aria-label="Region">
          <option value="">All regions</option>
          {REGIONS.map((r) => <option key={r}>{r}</option>)}
        </select>
        <input className="input" disabled={!canFilterAll} placeholder="District" value={g('district')} onChange={(e) => set('district', e.target.value)} aria-label="District" />
        <input className="input" disabled={!canFilterAll} placeholder="Neighbourhood" value={g('area')} onChange={(e) => set('area', e.target.value)} aria-label="Neighbourhood" />
        <input className="input" disabled={!canFilterAll} type="number" min={0} placeholder="Min rent (GH₵)" value={g('min')} onChange={(e) => set('min', e.target.value)} aria-label="Minimum rent" />
        <select className="input" disabled={!canFilterAll} value={g('baths')} onChange={(e) => set('baths', e.target.value)} aria-label="Bathrooms">
          <option value="">Any bathrooms</option>
          {[1, 2, 3].map((n) => <option key={n} value={n}>{n}+ bathrooms</option>)}
        </select>
        <select className="input" disabled={!canFilterAll} value={g('furnished')} onChange={(e) => set('furnished', e.target.value)} aria-label="Furnishing">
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
        {tick('parking')}{tick('water')}{tick('electricity')}{tick('security')}{tick('avail')}
        <button type="button" className="btn btn-ghost btn-sm" onClick={resetAllFilters}>
          Clear filters
        </button>
      </div>

      <div style={{ marginTop: '1.5rem' }}>
        {viewMode === 'map' && !busy && (
          <div style={{ marginBottom: '1.5rem' }}>
            <ExplorePropertyMap
              properties={rows}
              landmarkCenter={landmarkCenter}
              onLandmarkChange={setLandmarkCenter}
            />
          </div>
        )}

        <AnimatePresence mode="wait">
          {busy ? (
            <PropertyCardSkeleton key="explore-skel" count={6} />
          ) : rows.length ? (
            <motion.div
              key={`explore-grid-${page}-${sp.toString()}-${landmarkCenter?.name || ''}-${radiusKm}`}
              className="grid cards"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            >
              {rows.map((p: any) => <PropertyCard key={p.id} p={p} />)}
            </motion.div>
          ) : (
            <motion.div
              key="explore-empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <Empty title="No properties match these filters">
                <p>No active listings currently match that exact combination. Broaden your budget, area, or radius.</p>
                <button type="button" className="btn btn-primary btn-sm" onClick={resetAllFilters}>
                  Broaden search (reset all filters)
                </button>
              </Empty>
            </motion.div>
          )}
        </AnimatePresence>
        {isConfigured && entitled && (full.data?.count ?? 0) > PAGE && (
          <Pager page={page} setPage={setPage} total={full.data!.count} size={PAGE} />
        )}
        {full.isError && <div className="alert bad">Could not load properties. Please try again.</div>}
      </div>
    </>
  )
  return embedded ? body : <div className="container section">{body}</div>
}


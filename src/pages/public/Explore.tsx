import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { isConfigured, supabase } from '../../lib/supabase'
import { useEntitled } from '../../lib/hooks'
import { PropertyCard, toCard } from '../../components/PropertyCard'
import { Empty, Pager, PropertyCardSkeleton } from '../../components/Common'
import { PROPERTY_TYPES, REGIONS } from '../../lib/constants'
import { SHOWCASE_PROPERTIES } from '../../lib/media'

const PAGE = 12
const clean = (s: string) => s.replace(/[%,()*]/g, ' ').trim()
const SELECT = 'id,title,property_type,region,city,neighbourhood,monthly_rent,bedrooms,bathrooms,furnished,availability_status,landlord_verified,is_seed,property_images(image_url,is_cover,display_order)'

export default function Explore({ embedded }: { embedded?: boolean }) {
  const { entitled, loading } = useEntitled()
  const [sp, setSp] = useSearchParams()
  const [page, setPage] = useState(0)
  const canFilterAll = entitled || !isConfigured

  const g = (k: string) => sp.get(k) ?? ''
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp)
    v ? n.set(k, v) : n.delete(k)
    setSp(n, { replace: true })
    setPage(0)
  }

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

  const rows = isConfigured && entitled ? full.data?.rows ?? [] : previewRows
  const busy = isConfigured && (loading || (entitled ? full.isLoading : previews.isLoading))

  const body = (
    <>
      <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.6rem)' }}>{embedded ? 'Find a house' : 'Explore properties'}</h1>
      <p className="muted" style={{ marginBottom: '1rem' }}>
        Browse and filter reviewed rental homes across Ghana.
      </p>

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
        {tick('parking')}{tick('water')}{tick('electricity')}{tick('security')}{tick('avail')}
        <button className="btn btn-ghost btn-sm" onClick={() => { setSp({}); setPage(0) }}>Clear filters</button>
      </div>
      <div style={{ marginTop: '1.5rem' }}>
        <AnimatePresence mode="wait">
          {busy ? (
            <PropertyCardSkeleton key="explore-skel" count={6} />
          ) : rows.length ? (
            <motion.div
              key={`explore-grid-${page}-${sp.toString()}`}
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
              <Empty title="No properties match these filters"><p>Try a wider budget or another city.</p></Empty>
            </motion.div>
          )}
        </AnimatePresence>
        {isConfigured && entitled && (full.data?.count ?? 0) > PAGE && <Pager page={page} setPage={setPage} total={full.data!.count} size={PAGE} />}
        {full.isError && <div className="alert bad">Could not load properties. Please try again.</div>}
      </div>
    </>
  )
  return embedded ? body : <div className="container section">{body}</div>
}

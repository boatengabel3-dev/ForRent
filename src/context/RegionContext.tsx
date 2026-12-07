import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from './AuthContext'
import { isConfigured, supabase } from '../lib/supabase'
import { REGIONS } from '../lib/constants'
import { SHOWCASE_PROPERTIES } from '../lib/media'

interface RegionCtxValue {
  selectedRegion: string
  hasChosenRegion: boolean
  regionReady: boolean
  regionCounts: Record<string, number>
  totalAvailable: number
  countsLoading: boolean
  selectRegion: (region: string) => void
}

const Ctx = createContext<RegionCtxValue>({
  selectedRegion: '',
  hasChosenRegion: false,
  regionReady: false,
  regionCounts: {},
  totalAvailable: 0,
  countsLoading: false,
  selectRegion: () => {},
})

export const useRegion = () => useContext(Ctx)

const regionKey = (uid: string) => `forrent_region_v1:${uid}`
const doneKey = (uid: string) => `forrent_region_done_v1:${uid}`

export function canonicalRegionName(raw?: string | null): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/\s+region$/i, '')
    .toLowerCase()
  if (!cleaned || cleaned === 'all' || cleaned === 'all ghana') return ''
  return REGIONS.find((r) => r.toLowerCase() === cleaned) ?? ''
}

function emptyCountsMap(): Record<string, number> {
  const map: Record<string, number> = {}
  for (const r of REGIONS) map[r] = 0
  return map
}

function addShowcaseCounts(map: Record<string, number>) {
  for (const p of SHOWCASE_PROPERTIES) {
    if (p.availability_status === 'available') {
      const reg = canonicalRegionName(p.region)
      if (reg) map[reg] = (map[reg] ?? 0) + 1
    }
  }
}

export function RegionProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  const uid = profile?.id ?? ''
  const [selectedRegion, setSelectedRegion] = useState('')
  const [hasChosenRegion, setHasChosenRegion] = useState(false)
  const [hydratedUid, setHydratedUid] = useState('')

  // Hydrate saved region from localStorage first, then sync with Supabase profile preference if unset
  useEffect(() => {
    if (!uid) {
      setSelectedRegion('')
      setHasChosenRegion(false)
      setHydratedUid('')
      return
    }

    let cancelled = false
    let localRegion = ''
    let localDone = false
    try {
      localRegion = canonicalRegionName(localStorage.getItem(regionKey(uid)))
      localDone = localStorage.getItem(doneKey(uid)) === '1'
    } catch {
      localRegion = ''
      localDone = false
    }

    setSelectedRegion(localRegion)
    setHasChosenRegion(localDone)
    setHydratedUid(uid)

    if (isConfigured && !localDone && profile?.role !== 'admin') {
      const table = profile?.role === 'landlord' ? 'landlord_profiles' : 'tenant_profiles'
      const idCol = profile?.role === 'landlord' ? 'landlord_id' : 'tenant_id'
      const valCol = profile?.role === 'landlord' ? 'location' : 'preferred_location'

      void supabase
        .from(table)
        .select(valCol)
        .eq(idCol, uid)
        .maybeSingle()
        .then(({ data }) => {
          if (cancelled) return
          const dbRegion = canonicalRegionName((data as Record<string, any> | null)?.[valCol])
          if (dbRegion) {
            setSelectedRegion(dbRegion)
            setHasChosenRegion(true)
            try {
              localStorage.setItem(regionKey(uid), dbRegion)
              localStorage.setItem(doneKey(uid), '1')
            } catch {
              // ignore storage quota errors
            }
          }
        })
    }

    return () => {
      cancelled = true
    }
  }, [uid, profile?.role])

  // Query live available rental property counts across all 16 regions (works before and after payment)
  const countsQuery = useQuery({
    queryKey: ['region-availability-counts', uid],
    enabled: Boolean(uid),
    staleTime: 45_000,
    queryFn: async () => {
      const map = emptyCountsMap()

      if (!isConfigured) {
        addShowcaseCounts(map)
        return map
      }

      // 1. Public SECURITY DEFINER RPC (works for both unpaid and paid users)
      const rpcCounts = await supabase.rpc('public_region_counts')
      if (!rpcCounts.error && Array.isArray(rpcCounts.data) && rpcCounts.data.length > 0) {
        for (const row of rpcCounts.data as { region?: string; count?: number }[]) {
          const reg = canonicalRegionName(row.region)
          if (reg) map[reg] = Number(row.count ?? 0)
        }
        return map
      }

      // 2. Direct table read fallback (works for entitled / landlord / admin users)
      const { data, error } = await supabase
        .from('properties')
        .select('region, availability_status')
        .eq('listing_status', 'published')

      if (!error && Array.isArray(data) && data.length > 0) {
        for (const row of data) {
          const reg = canonicalRegionName(row.region)
          if (reg && row.availability_status !== 'rented' && row.availability_status !== 'unavailable') {
            map[reg] = (map[reg] ?? 0) + 1
          }
        }
        return map
      }

      // 3. Property previews RPC fallback, else showcase properties when database is empty
      const previewRes = await supabase.rpc('get_property_previews', { p_limit: 50 })
      const previews = Array.isArray(previewRes.data) ? previewRes.data : []
      if (previews.length > 0) {
        for (const row of previews) {
          const reg = canonicalRegionName((row as any).region)
          const status = String((row as any).availability_status ?? 'available')
          if (reg && status !== 'rented' && status !== 'unavailable') {
            map[reg] = (map[reg] ?? 0) + 1
          }
        }
        return map
      }

      addShowcaseCounts(map)
      return map
    },
  })

  const regionCounts = useMemo(() => {
    if (countsQuery.data) return countsQuery.data
    return emptyCountsMap()
  }, [countsQuery.data])

  const totalAvailable = useMemo(
    () => Object.values(regionCounts).reduce((sum, n) => sum + n, 0),
    [regionCounts],
  )

  const selectRegion = useCallback(
    (region: string) => {
      const valid = canonicalRegionName(region)
      setSelectedRegion(valid)
      setHasChosenRegion(true)

      if (uid) {
        try {
          localStorage.setItem(regionKey(uid), valid)
          localStorage.setItem(doneKey(uid), '1')
        } catch {
          // ignore storage quota errors
        }

        if (isConfigured && profile?.role !== 'admin') {
          if (profile?.role === 'landlord') {
            void supabase
              .from('landlord_profiles')
              .update({ location: valid || null })
              .eq('landlord_id', uid)
          } else {
            void supabase
              .from('tenant_profiles')
              .update({ preferred_location: valid || null })
              .eq('tenant_id', uid)
          }
        }
      }
    },
    [uid, profile?.role],
  )

  return (
    <Ctx.Provider
      value={{
        selectedRegion,
        hasChosenRegion,
        regionReady: Boolean(uid) && hydratedUid === uid,
        regionCounts,
        totalAvailable,
        countsLoading: countsQuery.isLoading,
        selectRegion,
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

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

export function RegionProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth()
  const uid = profile?.id ?? ''
  const [selectedRegion, setSelectedRegion] = useState('')
  const [hasChosenRegion, setHasChosenRegion] = useState(false)
  const [hydratedUid, setHydratedUid] = useState('')

  // Hydrate user's saved region preference whenever the signed-in profile changes
  useEffect(() => {
    if (!uid) {
      setSelectedRegion('')
      setHasChosenRegion(false)
      setHydratedUid('')
      return
    }
    try {
      const saved = localStorage.getItem(regionKey(uid)) ?? ''
      const done = localStorage.getItem(doneKey(uid)) === '1'
      setSelectedRegion(REGIONS.includes(saved) ? saved : '')
      setHasChosenRegion(done)
    } catch {
      setSelectedRegion('')
      setHasChosenRegion(false)
    }
    setHydratedUid(uid)
  }, [uid])

  // Query live available rental property counts across all 16 regions
  const countsQuery = useQuery({
    queryKey: ['region-availability-counts', uid],
    enabled: Boolean(uid),
    staleTime: 45_000,
    queryFn: async () => {
      const map: Record<string, number> = {}
      REGIONS.forEach((r) => {
        map[r] = 0
      })

      if (!isConfigured) {
        for (const p of SHOWCASE_PROPERTIES) {
          if (p.availability_status === 'available' && p.region in map) {
            map[p.region] = (map[p.region] ?? 0) + 1
          }
        }
        return map
      }

      const { data, error } = await supabase
        .from('properties')
        .select('region, availability_status')
        .eq('listing_status', 'published')

      if (!error && Array.isArray(data) && data.length > 0) {
        for (const row of data) {
          const r = String(row.region ?? '')
          if (row.availability_status !== 'rented' && row.availability_status !== 'unavailable') {
            map[r] = (map[r] ?? 0) + 1
          }
        }
        return map
      }

      const rpcRes = await supabase.rpc('get_property_previews', { p_limit: 12 })
      const previews = Array.isArray(rpcRes.data) ? rpcRes.data : []
      for (const row of previews) {
        const r = String((row as any).region ?? '')
        if ((row as any).availability_status !== 'rented') {
          map[r] = (map[r] ?? 0) + 1
        }
      }
      return map
    },
  })

  const regionCounts = useMemo(() => {
    if (countsQuery.data) return countsQuery.data
    const map: Record<string, number> = {}
    REGIONS.forEach((r) => {
      map[r] = 0
    })
    return map
  }, [countsQuery.data])

  const totalAvailable = useMemo(
    () => Object.values(regionCounts).reduce((sum, n) => sum + n, 0),
    [regionCounts]
  )

  const selectRegion = useCallback(
    (region: string) => {
      const valid = region && REGIONS.includes(region) ? region : ''
      setSelectedRegion(valid)
      setHasChosenRegion(true)

      if (uid) {
        try {
          localStorage.setItem(regionKey(uid), valid)
          localStorage.setItem(doneKey(uid), '1')
        } catch {
          // ignore storage quota errors
        }

        if (isConfigured && valid && profile?.role !== 'admin') {
          if (profile?.role === 'landlord') {
            void supabase
              .from('landlord_profiles')
              .update({ location: valid })
              .eq('landlord_id', uid)
          } else {
            void supabase
              .from('tenant_profiles')
              .update({ preferred_location: valid })
              .eq('tenant_id', uid)
          }
        }
      }
    },
    [uid, profile?.role]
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

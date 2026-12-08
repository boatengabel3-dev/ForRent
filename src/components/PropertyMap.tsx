import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps'
import {
  Calendar,
  Compass,
  ExternalLink,
  LocateFixed,
  Lock,
  MapPin,
  Navigation,
  Route,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { useAccessibility } from '../context/AccessibilityContext'
import { apiJson } from '../lib/aiClient'
import { GHANA_LANDMARKS } from '../lib/constants'
import { cityCoordsFor, extractRentPeriod, ghs, haversineKm, rentPeriodUnit } from '../lib/format'
export { cityCoordsFor }
import { getCityImage } from '../lib/media'
import type { PropertyCardData } from '../lib/types'

export const MAPS_API_KEY = (
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
  import.meta.env.VITE_GOOGLE_MAPS_KEY ||
  ''
).trim()

const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio']
const ACCRA_DEFAULT = { lat: 5.6037, lng: -0.187 }

export interface RouteStepInfo {
  instruction: string
  maneuver: string
  distanceText: string
  durationText: string
}

export interface RouteSummaryInfo {
  distanceText: string
  durationText: string
  distanceMeters: number
  steps: RouteStepInfo[]
}

export function requestCurrentPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('Location services are not supported in this browser.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        })
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location access was denied. Enable browser location or pick an address below.'))
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('Getting your GPS location timed out. Try again or search your area below.'))
        } else {
          reject(new Error('Could not detect your current GPS location right now.'))
        }
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
    )
  })
}

type AdvancedMarkerInstance = google.maps.marker.AdvancedMarkerElement

interface MarkerWithRefProps {
  position: { lat: number; lng: number }
  title?: string
  zIndex?: number
  onMarkerClick: (marker: AdvancedMarkerInstance) => void
  children?: React.ReactNode
}

function AdvancedMarkerWithRef({
  position,
  title,
  zIndex,
  onMarkerClick,
  children,
}: MarkerWithRefProps) {
  const [markerRef, marker] = useAdvancedMarkerRef()
  return (
    <AdvancedMarker
      ref={markerRef}
      position={position}
      title={title}
      zIndex={zIndex}
      onClick={() => {
        if (marker) onMarkerClick(marker)
      }}
    >
      {children}
    </AdvancedMarker>
  )
}

function CameraController({
  centerLat,
  centerLng,
  zoom,
}: {
  centerLat: number
  centerLng: number
  zoom: number
}) {
  const map = useMap()
  useEffect(() => {
    if (!map) return
    map.panTo({ lat: centerLat, lng: centerLng })
    map.setZoom(zoom)
  }, [map, centerLat, centerLng, zoom])
  return null
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>

function RoutePreview({
  originLat,
  originLng,
  destLat,
  destLng,
  travelMode,
  fitViewport = true,
  onSummary,
}: {
  originLat: number
  originLng: number
  destLat: number
  destLng: number
  travelMode: 'DRIVING' | 'WALKING' | 'TRANSIT'
  fitViewport?: boolean
  onSummary: (info: RouteSummaryInfo | null) => void
}) {
  const map = useMap()
  const routesLib = useMapsLibrary('routes')
  const { setMapsQuotaIssue } = useAccessibility()
  const polylinesRef = useRef<google.maps.Polyline[]>([])
  const lastFetchedKeyRef = useRef<string | null>(null)
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null)
  const onSummaryRef = useRef(onSummary)
  const setQuotaRef = useRef(setMapsQuotaIssue)
  onSummaryRef.current = onSummary
  setQuotaRef.current = setMapsQuotaIssue

  useEffect(() => {
    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null))
      return
    }
    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:${travelMode}`
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map)
      })
      return
    }

    let cancelled = false
    let activePromise: ComputeRoutesPromise
    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null))
      polylinesRef.current = []
      lastFetchedKeyRef.current = null

      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode: travelMode as google.maps.TravelModeString,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs', 'localizedValues'],
      })
      inFlightRef.current = { key: requestKey, promise: activePromise }
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null
        lastFetchedKeyRef.current = requestKey
        if (!routes || routes.length === 0) {
          onSummaryRef.current(null)
          return
        }
        const route = routes[0]
        const newPolylines = route.createPolylines()
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({ strokeColor: '#E5BA58', strokeOpacity: 0.94, strokeWeight: 5 })
          polyline.setMap(map)
        })
        polylinesRef.current = newPolylines
        if (fitViewport && route.viewport) map.fitBounds(route.viewport)

        const rawSteps = (route.legs || []).flatMap((leg: any) => leg?.steps || [])
        const steps: RouteStepInfo[] = rawSteps
          .map((st: any) => {
            const td = st.transitDetails as any
            const transitLabel = td?.transitLine?.nameShort || td?.transitLine?.name || ''
            const rawInst = String(st.instructions || '')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
            const fallbackInst = st.maneuver
              ? String(st.maneuver).replace(/_/g, ' ').toLowerCase()
              : 'Continue along route'
            const baseInst = rawInst || fallbackInst
            const instruction =
              transitLabel && !baseInst.includes(transitLabel)
                ? `${baseInst} (${transitLabel})`
                : baseInst
            const distanceText =
              st.localizedValues?.distance?.text ||
              (typeof st.distanceMeters === 'number'
                ? st.distanceMeters >= 1000
                  ? `${(st.distanceMeters / 1000).toFixed(1)} km`
                  : `${Math.round(st.distanceMeters)} m`
                : '')
            const durationText =
              st.localizedValues?.staticDuration?.text ||
              (typeof st.staticDurationMillis === 'number'
                ? `${Math.max(1, Math.round(st.staticDurationMillis / 60000))} min`
                : '')
            return {
              instruction,
              maneuver: String(st.maneuver || 'STRAIGHT'),
              distanceText,
              durationText,
            }
          })
          .filter((s: RouteStepInfo) => Boolean(s.instruction))

        const distanceMeters = typeof route.distanceMeters === 'number' ? route.distanceMeters : 0
        const distText =
          (route as any).localizedValues?.distance?.text ||
          (typeof route.distanceMeters === 'number'
            ? route.distanceMeters >= 1000
              ? `${(route.distanceMeters / 1000).toFixed(1)} km`
              : `${Math.round(route.distanceMeters)} m`
            : '')
        const durText =
          (route as any).localizedValues?.duration?.text ||
          (typeof route.durationMillis === 'number'
            ? `${Math.max(1, Math.round(route.durationMillis / 60000))} min`
            : '')

        onSummaryRef.current(
          distText || durText || steps.length > 0
            ? { distanceText: distText, durationText: durText, distanceMeters, steps }
            : null
        )
      })
      .catch((err: any) => {
        if (cancelled) return
        if (inFlightRef.current?.key === requestKey) inFlightRef.current = null
        lastFetchedKeyRef.current = requestKey
        const msg = String(err?.message || err || '')
        if (/RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded|429/i.test(msg)) {
          setQuotaRef.current('Google Maps Platform quota reached for route calculations.')
        }
        onSummaryRef.current(null)
      })

    return () => {
      cancelled = true
    }
  }, [routesLib, map, originLat, originLng, destLat, destLng, travelMode, fitViewport])

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null))
      polylinesRef.current = []
    }
  }, [])

  return null
}

/** Modern Places (New) Autocomplete input anchored to Ghana (`includedRegionCodes: ['gh']`). */
function GhanaPlaceSearchBox({
  placeholder,
  onSelectPlace,
}: {
  placeholder: string
  onSelectPlace: (place: { name: string; address: string; lat: number; lng: number }) => void
}) {
  const placesLib = useMapsLibrary('places')
  const { setMapsQuotaIssue } = useAccessibility()
  const [input, setInput] = useState('')
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(false)
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null)
  const lastFetchedRef = useRef<string | null>(null)

  useEffect(() => {
    if (!placesLib) return
    const q = input.trim()
    if (!q) {
      lastFetchedRef.current = null
      setSuggestions([])
      setErr(false)
      return
    }
    const key = q
    if (lastFetchedRef.current === key) return

    let cancelled = false
    let completed = false
    const t = window.setTimeout(() => {
      if (cancelled) return
      lastFetchedRef.current = key
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new placesLib.AutocompleteSessionToken()
      }
      setBusy(true)
      setErr(false)
      placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: q,
        includedRegionCodes: ['gh'],
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return
          completed = true
          setSuggestions(res.suggestions || [])
          setBusy(false)
        })
        .catch((e: any) => {
          if (cancelled) return
          completed = true
          setSuggestions([])
          setBusy(false)
          setErr(true)
          const msg = String(e?.message || e || '')
          if (/RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|429/i.test(msg)) {
            setMapsQuotaIssue('Google Maps Platform quota reached for place autocomplete.')
          }
        })
    }, 300)

    return () => {
      cancelled = true
      window.clearTimeout(t)
      if (!completed && lastFetchedRef.current === key) {
        lastFetchedRef.current = null
        setBusy(false)
      }
    }
  }, [placesLib, input, setMapsQuotaIssue])

  const pick = useCallback(
    async (s: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !s.placePrediction) return
      try {
        const place = s.placePrediction.toPlace()
        await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] })
        const loc = place.location
        if (loc) {
          onSelectPlace({
            name: place.displayName || s.placePrediction.text.text,
            address: place.formattedAddress || s.placePrediction.text.text,
            lat: loc.lat(),
            lng: loc.lng(),
          })
        }
        setInput(s.placePrediction.text.text)
        setSuggestions([])
        sessionTokenRef.current = null
        lastFetchedRef.current = null
      } catch (e: any) {
        setErr(true)
        const msg = String(e?.message || e || '')
        if (/RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|429/i.test(msg)) {
          setMapsQuotaIssue('Google Maps Platform quota reached.')
        }
      }
    },
    [placesLib, onSelectPlace, setMapsQuotaIssue]
  )

  return (
    <div className="gmp-autocomplete-wrap">
      <div className="gmp-autocomplete-input-row">
        <Search size={15} className="muted" aria-hidden="true" />
        <input
          type="text"
          className="input"
          value={input}
          onInput={(e: FormEvent<HTMLInputElement>) => setInput(e.currentTarget.value)}
          placeholder={placeholder}
          aria-label={placeholder}
        />
      </div>
      {busy && <div className="small muted" style={{ marginTop: '.25rem' }}>Searching Ghana places…</div>}
      {err && (
        <div className="small muted" style={{ marginTop: '.25rem' }}>
          Place suggestions unavailable; choose a landmark below.
        </div>
      )}
      {suggestions.length > 0 && (
        <ul className="gmp-suggestions" role="listbox" aria-label="Ghana location suggestions">
          {suggestions.slice(0, 5).map((s) => {
            const p = s.placePrediction
            if (!p) return null
            return (
              <li key={p.placeId || p.text.text}>
                <button type="button" onClick={() => void pick(s)}>
                  <MapPin size={14} />
                  <span>{p.text.text}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function MapStrip({
  pins,
  selectedId,
  onSelect,
  onBookViewing,
}: {
  pins: { prop: PropertyCardData; dist: number | null }[]
  selectedId: string | null
  onSelect: (id: string) => void
  onBookViewing?: (p: PropertyCardData) => void
}) {
  if (!pins.length) return null
  return (
    <div className="lg-map-strip" role="region" aria-label="Properties on map">
      {pins.map(({ prop, dist }) => {
        const active = selectedId === prop.id
        const img = prop.cover_url || getCityImage(prop.city)
        return (
          <div
            key={prop.id}
            className={`lg-map-strip-card${active ? ' active' : ''}`}
            onClick={() => onSelect(prop.id)}
            style={{ cursor: 'pointer' }}
          >
            <div className="lg-map-strip-img">
              <img src={img} alt={prop.title} loading="lazy" referrerPolicy="no-referrer" />
            </div>
            <div className="stack" style={{ gap: '.18rem', minWidth: 0 }}>
              <div className="row" style={{ gap: '.3rem', flexWrap: 'nowrap' }}>
                {prop.landlord_verified && (
                  <span className="badge ok" style={{ padding: '.12rem .42rem', fontSize: '.66rem' }}>
                    <ShieldCheck size={10} /> Verified
                  </span>
                )}
                {dist !== null && (
                  <span className="small" style={{ fontSize: '.68rem', color: '#E5BA58', fontWeight: 700 }}>
                    {dist.toFixed(1)} km away
                  </span>
                )}
              </div>
              <strong
                style={{
                  fontSize: '.84rem',
                  color: '#FFFFFF',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {prop.title}
              </strong>
              <span
                style={{
                  fontSize: '.74rem',
                  color: 'rgba(247,246,241,0.68)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {[prop.neighbourhood, prop.city].filter(Boolean).join(', ')}
              </span>
              <div className="row between" style={{ gap: '.35rem', marginTop: '.12rem' }}>
                <span style={{ fontWeight: 800, fontSize: '.84rem', color: '#E5BA58' }}>
                  {ghs(prop.monthly_rent)}
                  <small style={{ fontWeight: 500, color: 'rgba(247,246,241,0.65)' }}>
                    /{rentPeriodUnit(extractRentPeriod(prop)).slice(0, 2)}
                  </small>
                </span>
                {onBookViewing ? (
                  <button
                    type="button"
                    className="btn btn-gold btn-sm"
                    style={{ minHeight: 28, padding: '.18rem .55rem', fontSize: '.72rem' }}
                    onClick={(e) => {
                      e.stopPropagation()
                      onBookViewing(prop)
                    }}
                  >
                    <Calendar size={11} /> Book
                  </button>
                ) : (
                  <Link
                    to={`/properties/${prop.id}`}
                    className="btn btn-ghost btn-sm"
                    style={{ minHeight: 28, padding: '.18rem .55rem', fontSize: '.72rem' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    View
                  </Link>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function ExplorePropertyMap({
  properties,
  landmarkCenter,
  onLandmarkChange,
  onBookViewing,
  onUseMyLocation,
  geoBusy,
  geoError,
}: {
  properties: PropertyCardData[]
  landmarkCenter: { name: string; lat: number; lng: number } | null
  onLandmarkChange: (lm: { name: string; lat: number; lng: number } | null) => void
  onBookViewing?: (p: PropertyCardData) => void
  onUseMyLocation?: () => void
  geoBusy?: boolean
  geoError?: string
}) {
  const { setMapsQuotaIssue } = useAccessibility()
  const [selectedId, setSelectedId] = useState<string | null>(properties[0]?.id ?? null)
  const [selectedMarker, setSelectedMarker] = useState<AdvancedMarkerInstance | null>(null)
  const [exploreRoute, setExploreRoute] = useState<RouteSummaryInfo | null>(null)
  const [localGeoBusy, setLocalGeoBusy] = useState(false)
  const [localGeoErr, setLocalGeoErr] = useState('')

  useEffect(() => {
    setExploreRoute(null)
  }, [selectedId, landmarkCenter?.lat, landmarkCenter?.lng])

  const handleUseLocation = async () => {
    if (onUseMyLocation) {
      onUseMyLocation()
      return
    }
    setLocalGeoBusy(true)
    setLocalGeoErr('')
    try {
      const coords = await requestCurrentPosition()
      onLandmarkChange({ name: 'My Current Location', lat: coords.lat, lng: coords.lng })
    } catch (e: any) {
      setLocalGeoErr(e?.message || 'Could not access your GPS location.')
    } finally {
      setLocalGeoBusy(false)
    }
  }

  const effectiveGeoBusy = geoBusy ?? localGeoBusy
  const effectiveGeoErr = geoError || localGeoErr

  const pins = properties.map((p) => {
    const exact = p.latitude != null && p.longitude != null && !Number.isNaN(Number(p.latitude))
    const fallback = cityCoordsFor(p.city)
    const lat = exact ? Number(p.latitude) : fallback?.lat ?? ACCRA_DEFAULT.lat
    const lng = exact ? Number(p.longitude) : fallback?.lng ?? ACCRA_DEFAULT.lng
    const approx = !exact || Boolean(p.is_approx_coords)
    const dist = landmarkCenter ? haversineKm(lat, lng, landmarkCenter.lat, landmarkCenter.lng) : null
    return { prop: p, lat, lng, approx, dist }
  })

  const selectedPin = pins.find((x) => x.prop.id === selectedId) ?? pins[0] ?? null
  const center =
    landmarkCenter ?? (pins[0] ? { lat: pins[0].lat, lng: pins[0].lng } : ACCRA_DEFAULT)

  // Normalized coordinates for fallback vector canvas when MAPS_API_KEY is absent
  const vectorPinPositions = (() => {
    if (!pins.length) return []
    const lats = pins.map((p) => p.lat)
    const lngs = pins.map((p) => p.lng)
    const minLat = Math.min(...lats)
    const maxLat = Math.max(...lats)
    const minLng = Math.min(...lngs)
    const maxLng = Math.max(...lngs)
    const latSpan = Math.max(0.08, maxLat - minLat)
    const lngSpan = Math.max(0.08, maxLng - minLng)

    return pins.map((p, idx) => {
      const spreadX =
        maxLng - minLng < 0.005
          ? 20 + ((idx * 23) % 60)
          : 16 + ((p.lng - minLng) / lngSpan) * 68
      const spreadY =
        maxLat - minLat < 0.005
          ? 22 + ((idx * 19) % 52)
          : 18 + (1 - (p.lat - minLat) / latSpan) * 58
      return { ...p, leftPct: Math.min(86, Math.max(12, spreadX)), topPct: Math.min(78, Math.max(16, spreadY)) }
    })
  })()

  if (!MAPS_API_KEY) {
    return (
      <div className="card flat stack gmp-explore-box">
        <div className="gmp-controls-row" style={{ justifyContent: 'space-between' }}>
          <div className="row" style={{ gap: '.45rem' }}>
            <Compass size={17} color="#E5BA58" />
            <strong style={{ color: '#FFFFFF', fontSize: '.96rem' }}>
              Interactive Ghana Map{landmarkCenter ? ` · From ${landmarkCenter.name}` : ''}
            </strong>
          </div>
          <div className="row" style={{ gap: '.45rem' }}>
            <button
              type="button"
              className="btn btn-gold btn-sm"
              disabled={effectiveGeoBusy}
              onClick={() => void handleUseLocation()}
            >
              <LocateFixed size={14} />
              {effectiveGeoBusy ? 'Locating…' : 'Use My Location'}
            </button>
            {landmarkCenter && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onLandmarkChange(null)}
              >
                Reset focus
              </button>
            )}
          </div>
        </div>
        {effectiveGeoErr && <div className="alert bad">{effectiveGeoErr}</div>}

        <div className="gmp-map-canvas" style={{ position: 'relative' }}>
          <svg
            viewBox="0 0 800 420"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          >
            <defs>
              <radialGradient id="ghMapGlow" cx="52%" cy="46%" r="58%">
                <stop offset="0%" stopColor="rgba(229,186,88,0.16)" />
                <stop offset="60%" stopColor="rgba(18,52,39,0.45)" />
                <stop offset="100%" stopColor="rgba(8,19,15,0.95)" />
              </radialGradient>
            </defs>
            <rect width="800" height="420" fill="#0B1B15" />
            <rect width="800" height="420" fill="url(#ghMapGlow)" />
            <path d="M-20 340 Q 220 290, 430 330 T 830 285 L 830 430 L -20 430 Z" fill="rgba(195,148,55,0.22)" />
            <path d="M-10 342 Q 220 292, 430 332 T 825 288" fill="none" stroke="rgba(246,226,153,0.45)" strokeWidth="2.4" />
            <path d="M80 40 C 210 130, 360 155, 730 95" fill="none" stroke="rgba(229,186,88,0.48)" strokeWidth="2.5" />
            <path d="M40 235 C 240 205, 480 245, 760 185" fill="none" stroke="rgba(229,186,88,0.34)" strokeWidth="1.9" />
            <path d="M310 10 C 335 140, 355 260, 380 410" fill="none" stroke="rgba(229,186,88,0.36)" strokeWidth="2" />
            <path d="M530 20 C 510 140, 495 250, 560 390" fill="none" stroke="rgba(229,186,88,0.28)" strokeWidth="1.6" />
          </svg>

          {vectorPinPositions.map(({ prop, approx, leftPct, topPct }) => {
            const active = selectedPin?.prop.id === prop.id
            return (
              <button
                key={prop.id}
                type="button"
                className={`gmp-price-pin${active ? ' active' : ''}${approx ? ' approx' : ''}`}
                style={{
                  position: 'absolute',
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  transform: `translate(-50%, -50%) scale(${active ? 1.12 : 1})`,
                  zIndex: active ? 20 : 5,
                }}
                onClick={() => setSelectedId(prop.id)}
              >
                {ghs(prop.monthly_rent)}
              </button>
            )
          })}

          {selectedPin && (
            <div
              style={{
                position: 'absolute',
                top: '.85rem',
                left: '.85rem',
                zIndex: 25,
                padding: '.45rem .8rem',
                borderRadius: '999px',
                background: 'rgba(8, 19, 15, 0.78)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                color: '#F7F6F1',
                fontSize: '.78rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '.4rem',
              }}
            >
              <MapPin size={13} color="#E5BA58" />
              <span>
                {selectedPin.prop.neighbourhood || selectedPin.prop.city}
                {selectedPin.dist !== null ? ` · ~${selectedPin.dist.toFixed(1)} km away` : ''}
              </span>
            </div>
          )}
        </div>

        <div className="filter-pills-row" style={{ marginBottom: 0 }}>
          {GHANA_LANDMARKS.map((lm) => {
            const on = landmarkCenter?.name === lm.name
            return (
              <button
                key={lm.id}
                type="button"
                className={`filter-pill${on ? ' active' : ''}`}
                onClick={() => onLandmarkChange(on ? null : lm)}
              >
                <MapPin size={12} />
                {lm.name}
              </button>
            )
          })}
        </div>

        <MapStrip
          pins={pins}
          selectedId={selectedPin?.prop.id ?? null}
          onSelect={(id) => setSelectedId(id)}
          onBookViewing={onBookViewing}
        />
      </div>
    )
  }

  return (
    <div className="card flat stack gmp-explore-box">
      <APIProvider
        apiKey={MAPS_API_KEY}
        region="GH"
        language="en"
        libraries={['marker', 'places', 'routes']}
        onError={() => setMapsQuotaIssue('Google Maps failed to load or demo quota was exceeded.')}
      >
        <div className="gmp-controls-row">
          <button
            type="button"
            className={`btn btn-sm ${landmarkCenter?.name === 'My Current Location' ? 'btn-gold' : 'btn-primary'}`}
            disabled={effectiveGeoBusy}
            onClick={() => void handleUseLocation()}
          >
            <LocateFixed size={14} />
            <span>{effectiveGeoBusy ? 'Locating…' : 'Use My Location'}</span>
          </button>
          <div style={{ flex: '1 1 240px' }}>
            <GhanaPlaceSearchBox
              placeholder="Search starting point or landmark in Ghana (e.g. Legon, Circle)"
              onSelectPlace={(pl) => onLandmarkChange({ name: pl.name, lat: pl.lat, lng: pl.lng })}
            />
          </div>
          <select
            className="input"
            style={{ maxWidth: 230 }}
            aria-label="Filter near Ghanaian landmark"
            value={landmarkCenter?.name || ''}
            onChange={(e) => {
              const found = GHANA_LANDMARKS.find((l) => l.name === e.target.value)
              onLandmarkChange(found ? { name: found.name, lat: found.lat, lng: found.lng } : null)
            }}
          >
            <option value="">All areas across Ghana</option>
            {GHANA_LANDMARKS.map((lm) => (
              <option key={lm.id} value={lm.name}>
                Near {lm.name}
              </option>
            ))}
          </select>
          {landmarkCenter && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onLandmarkChange(null)}>
              Reset focus
            </button>
          )}
        </div>

        {effectiveGeoErr && <div className="alert bad">{effectiveGeoErr}</div>}

        <div className="gmp-map-canvas">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            colorScheme="DARK"
            defaultCenter={center}
            defaultZoom={landmarkCenter ? 13 : 11}
            gestureHandling="greedy"
            internalUsageAttributionIds={ATTRIBUTION_IDS}
          >
            <CameraController
              centerLat={center.lat}
              centerLng={center.lng}
              zoom={landmarkCenter ? 13 : 11}
            />
            {landmarkCenter && (
              <AdvancedMarker
                position={{ lat: landmarkCenter.lat, lng: landmarkCenter.lng }}
                title={landmarkCenter.name}
              >
                <Pin background="#D4A84F" borderColor="#123C32" glyphColor="#123C32" />
              </AdvancedMarker>
            )}
            {landmarkCenter && selectedPin && (
              <RoutePreview
                originLat={landmarkCenter.lat}
                originLng={landmarkCenter.lng}
                destLat={selectedPin.lat}
                destLng={selectedPin.lng}
                travelMode="DRIVING"
                fitViewport={false}
                onSummary={setExploreRoute}
              />
            )}
            {pins.map(({ prop, lat, lng, approx }, idx) => (
              <AdvancedMarkerWithRef
                key={prop.id}
                position={{ lat, lng }}
                zIndex={selectedId === prop.id ? 999 : 10 + idx}
                title={prop.title}
                onMarkerClick={(marker) => {
                  setSelectedId(prop.id)
                  setSelectedMarker(marker)
                }}
              >
                <div
                  className={`gmp-price-pin${selectedId === prop.id ? ' active' : ''}${approx ? ' approx' : ''}`}
                >
                  <span>{ghs(prop.monthly_rent)}</span>
                </div>
              </AdvancedMarkerWithRef>
            ))}

            {selectedPin && selectedMarker && (
              <InfoWindow anchor={selectedMarker} onCloseClick={() => setSelectedId(null)}>
                <div className="gmp-infowindow">
                  <strong>{selectedPin.prop.title}</strong>
                  <div className="small">
                    {[selectedPin.prop.neighbourhood, selectedPin.prop.city]
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                  <div style={{ fontWeight: 700, color: '#123C32', margin: '.25rem 0' }}>
                    {ghs(selectedPin.prop.monthly_rent)} /{' '}
                    {rentPeriodUnit(extractRentPeriod(selectedPin.prop))}
                  </div>
                  {selectedPin.approx && (
                    <div className="small" style={{ color: '#6F756F' }}>
                      Approximate area marker (exact pin hidden or not set)
                    </div>
                  )}
                  {exploreRoute && landmarkCenter ? (
                    <div className="small" style={{ color: '#123C32', fontWeight: 700, marginTop: '.2rem' }}>
                      Road route from {landmarkCenter.name}: {exploreRoute.distanceText} ·{' '}
                      {exploreRoute.durationText}
                    </div>
                  ) : selectedPin.dist !== null && landmarkCenter ? (
                    <div className="small" style={{ color: '#123C32', fontWeight: 600 }}>
                      ~{selectedPin.dist.toFixed(1)} km from {landmarkCenter.name}
                    </div>
                  ) : null}
                  <div className="row" style={{ gap: '.35rem', marginTop: '.45rem' }}>
                    <Link
                      className="btn btn-primary btn-sm"
                      to={`/properties/${selectedPin.prop.id}`}
                    >
                      View listing
                    </Link>
                    <Link
                      className="btn btn-gold btn-sm"
                      to={`/properties/${selectedPin.prop.id}#property-location`}
                    >
                      Directions →
                    </Link>
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>

        <MapStrip
          pins={pins}
          selectedId={selectedPin?.prop.id ?? null}
          onSelect={(id) => setSelectedId(id)}
          onBookViewing={onBookViewing}
        />

        <p className="small muted" style={{ margin: 0 }}>
          Map pins marked with dashed outlines show approximate neighbourhood locations when exact
          coordinates are hidden or not supplied by the landlord. Tap any house pin while your location
          or landmark is set to preview the road route and distance.
        </p>
      </APIProvider>
    </div>
  )
}

export function PropertyDetailMap({
  p,
  onUnlockLocation,
}: {
  p: any
  onUnlockLocation?: () => void
}) {
  const { setMapsQuotaIssue } = useAccessibility()
  const exact = p.latitude != null && p.longitude != null && !Number.isNaN(Number(p.latitude))
  const fallback = cityCoordsFor(p.city)
  const targetLat = p.entitled && exact ? Number(p.latitude) : fallback?.lat ?? ACCRA_DEFAULT.lat
  const targetLng = p.entitled && exact ? Number(p.longitude) : fallback?.lng ?? ACCRA_DEFAULT.lng
  const isApprox = !exact || !p.entitled

  const [origin, setOrigin] = useState<{
    name: string
    lat: number
    lng: number
    isUserGps?: boolean
  } | null>(null)
  const [geoBusy, setGeoBusy] = useState(false)
  const [geoError, setGeoError] = useState('')
  const [travelMode, setTravelMode] = useState<'DRIVING' | 'WALKING' | 'TRANSIT'>('DRIVING')
  const [routeSummary, setRouteSummary] = useState<RouteSummaryInfo | null>(null)
  const [showSteps, setShowSteps] = useState(true)

  const [nearbyBusy, setNearbyBusy] = useState(false)
  const [nearbyError, setNearbyError] = useState('')
  const [nearbyTopic, setNearbyTopic] = useState('trotro stops, transit & key essentials')
  const [customAsk, setCustomAsk] = useState('')
  const [nearbyData, setNearbyData] = useState<{
    answer: string
    mapSources: { title: string; uri: string; reviewSnippets?: string[] }[]
    updatedAt?: string
  } | null>(null)

  const autoFetchedIdRef = useRef<string | null>(null)

  const areaName = [p.neighbourhood, p.district, p.city, p.region, 'Ghana']
    .filter(Boolean)
    .join(', ')

  const askMapsGrounding = useCallback(
    async (topic: string, mode: 'nearby' | 'commute' | 'pulse' = 'pulse') => {
      setNearbyTopic(topic)
      setNearbyBusy(true)
      setNearbyError('')
      try {
        const res = await apiJson('/api/ai/maps-assistant', {
          body: {
            prompt: `Around ${areaName}: provide real-time Google Maps information about ${topic}.`,
            areaLabel: areaName,
            mode,
            latitude: targetLat,
            longitude: targetLng,
          },
        })
        setNearbyData(res)
      } catch (e: any) {
        setNearbyError(e?.message || 'Could not load real-time neighbourhood intelligence right now.')
      } finally {
        setNearbyBusy(false)
      }
    },
    [areaName, targetLat, targetLng]
  )

  // Automatically fetch a fresh Google Maps neighbourhood pulse once per property view
  useEffect(() => {
    const pid = String(p?.id || areaName)
    if (autoFetchedIdRef.current === pid) return
    autoFetchedIdRef.current = pid
    void askMapsGrounding('trotro & transit stops, supermarkets, clinics & live area highlights', 'pulse')
  }, [p?.id, areaName, askMapsGrounding])

  const useMyLocation = async () => {
    setGeoBusy(true)
    setGeoError('')
    try {
      const coords = await requestCurrentPosition()
      setRouteSummary(null)
      setOrigin({
        name: 'My Current Location',
        lat: coords.lat,
        lng: coords.lng,
        isUserGps: true,
      })
    } catch (e: any) {
      setGeoError(e?.message || 'Unable to detect your location.')
    } finally {
      setGeoBusy(false)
    }
  }

  const directDistanceKm = origin
    ? haversineKm(origin.lat, origin.lng, targetLat, targetLng)
    : null

  const googleMapsMode =
    travelMode === 'WALKING' ? 'walking' : travelMode === 'TRANSIT' ? 'transit' : 'driving'

  const externalDirectionsUrl = origin
    ? `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${targetLat},${targetLng}&travelmode=${googleMapsMode}`
    : `https://www.google.com/maps/dir/?api=1&destination=${targetLat},${targetLng}&travelmode=${googleMapsMode}`

  const renderOriginAndRouteControls = (showAutocomplete: boolean) => (
    <div className="gmp-directions-card">
      <div className="row between" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: '.45rem' }}>
          <Route size={17} color="var(--gold-2)" />
          Distance &amp; Directions to This House
        </strong>
        {origin && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setOrigin(null)
              setRouteSummary(null)
            }}
          >
            Clear origin
          </button>
        )}
      </div>

      <div className="gmp-origin-bar">
        <button
          type="button"
          className={`btn btn-sm ${origin?.isUserGps ? 'btn-gold' : 'btn-primary'}`}
          disabled={geoBusy}
          onClick={() => void useMyLocation()}
        >
          <LocateFixed size={15} />
          <span>{geoBusy ? 'Locating…' : 'Use My Location'}</span>
        </button>

        {showAutocomplete ? (
          <GhanaPlaceSearchBox
            placeholder="Search your starting point in Ghana (e.g. Circle, Legon, Tema)…"
            onSelectPlace={(pl) => {
              setGeoError('')
              setRouteSummary(null)
              setOrigin({ name: pl.name, lat: pl.lat, lng: pl.lng })
            }}
          />
        ) : (
          <span className="small muted">Pick your starting landmark or GPS location</span>
        )}

        <select
          className="input"
          aria-label="Pick a Ghanaian starting landmark"
          value={!origin?.isUserGps ? origin?.name || '' : ''}
          onChange={(e) => {
            const lm = GHANA_LANDMARKS.find((x) => x.name === e.target.value)
            setGeoError('')
            setRouteSummary(null)
            setOrigin(lm ? { name: lm.name, lat: lm.lat, lng: lm.lng } : null)
          }}
        >
          <option value="">Or pick Ghanaian landmark…</option>
          {GHANA_LANDMARKS.map((lm) => (
            <option key={lm.id} value={lm.name}>
              From {lm.name}
            </option>
          ))}
        </select>
      </div>

      {geoError && <div className="alert bad">{geoError}</div>}

      {origin && (
        <>
          <div className="filter-pills-row" style={{ marginBottom: 0 }}>
            {(
              [
                { id: 'DRIVING', label: 'Driving / Car' },
                { id: 'TRANSIT', label: 'Trotro / Transit' },
                { id: 'WALKING', label: 'Walking' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                className={`filter-pill${travelMode === m.id ? ' active' : ''}`}
                onClick={() => {
                  setRouteSummary(null)
                  setTravelMode(m.id)
                }}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="gmp-route-metrics">
            <div>
              <div className="gmp-metric-figures">
                <span className="gmp-metric-dist">
                  {routeSummary?.distanceText ||
                    (directDistanceKm !== null ? `~${directDistanceKm.toFixed(1)} km (direct)` : 'Calculating…')}
                </span>
                {routeSummary?.durationText && (
                  <span className="gmp-metric-time">· {routeSummary.durationText}</span>
                )}
              </div>
              <div className="small muted" style={{ marginTop: '.2rem' }}>
                From <strong>{origin.name}</strong> to{' '}
                <strong>
                  {isApprox
                    ? `${[p.neighbourhood, p.city].filter(Boolean).join(', ')} (approx. area)`
                    : p.title}
                </strong>
                {directDistanceKm !== null && routeSummary?.distanceText
                  ? ` · ${directDistanceKm.toFixed(1)} km straight-line`
                  : ''}
              </div>
            </div>

            <div className="row" style={{ gap: '.45rem', flexWrap: 'wrap' }}>
              {isApprox && onUnlockLocation && (
                <button type="button" className="btn btn-gold btn-sm" onClick={onUnlockLocation}>
                  <Lock size={13} /> Unlock exact house pin
                </button>
              )}
              <a
                className="btn btn-primary btn-sm"
                href={externalDirectionsUrl}
                target="_blank"
                rel="noreferrer"
              >
                <Navigation size={14} /> Open GPS Navigation
                <ExternalLink size={12} />
              </a>
            </div>
          </div>

          {routeSummary && routeSummary.steps.length > 0 && (
            <div className="stack" style={{ gap: '.45rem' }}>
              <div className="row between">
                <strong className="small">
                  Turn-by-Turn Directions ({routeSummary.steps.length}{' '}
                  {routeSummary.steps.length === 1 ? 'step' : 'steps'})
                </strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowSteps((v) => !v)}
                >
                  {showSteps ? 'Hide steps' : 'Show steps'}
                </button>
              </div>
              {showSteps && (
                <div className="gmp-steps-list" role="list" aria-label="Turn-by-turn directions">
                  {routeSummary.steps.map((st, idx) => (
                    <div key={`${idx}-${st.instruction.slice(0, 18)}`} className="gmp-step-row" role="listitem">
                      <span className="gmp-step-num">{idx + 1}</span>
                      <span>{st.instruction}</span>
                      <span className="gmp-step-meta">
                        {[st.distanceText, st.durationText].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )

  return (
    <div className="stack">
      <div className="row between" style={{ gap: '.75rem', flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: 0 }}>Location, Distance &amp; Directions in Ghana</h3>
          <p className="small muted" style={{ margin: '.15rem 0 0' }}>
            {isApprox
              ? `Showing approximate area around ${[p.neighbourhood, p.city].filter(Boolean).join(', ') || 'Ghana'} — check distance now, or unlock your Access Pass for the exact house pin.`
              : 'Exact house location unlocked for turn-by-turn navigation.'}
          </p>
        </div>
        {!p.entitled && onUnlockLocation ? (
          <button type="button" className="btn btn-gold btn-sm" onClick={onUnlockLocation}>
            <MapPin size={14} /> Access Exact Location
          </button>
        ) : (
          <a
            className="btn btn-ghost btn-sm"
            href={externalDirectionsUrl}
            target="_blank"
            rel="noreferrer"
          >
            <Navigation size={14} /> Open in Google Maps
            <ExternalLink size={12} />
          </a>
        )}
      </div>

      {MAPS_API_KEY ? (
        <APIProvider
          apiKey={MAPS_API_KEY}
          region="GH"
          language="en"
          libraries={['marker', 'routes', 'places']}
          onError={() => setMapsQuotaIssue('Google Maps could not initialize on this view.')}
        >
          {renderOriginAndRouteControls(true)}

          <div className="gmp-map-canvas small-map">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              colorScheme="DARK"
              defaultCenter={{ lat: targetLat, lng: targetLng }}
              defaultZoom={p.entitled && exact ? 15 : 13}
              gestureHandling="greedy"
              internalUsageAttributionIds={ATTRIBUTION_IDS}
            >
              <AdvancedMarker position={{ lat: targetLat, lng: targetLng }} title={p.title}>
                <Pin background="#123C32" borderColor="#D4A84F" glyphColor="#D4A84F" />
              </AdvancedMarker>
              {origin && (
                <>
                  <AdvancedMarker
                    position={{ lat: origin.lat, lng: origin.lng }}
                    title={origin.name}
                  >
                    <Pin background="#D4A84F" borderColor="#123C32" glyphColor="#123C32" />
                  </AdvancedMarker>
                  <RoutePreview
                    originLat={origin.lat}
                    originLng={origin.lng}
                    destLat={targetLat}
                    destLng={targetLng}
                    travelMode={travelMode}
                    onSummary={setRouteSummary}
                  />
                </>
              )}
            </GoogleMap>
          </div>
        </APIProvider>
      ) : (
        <>
          {renderOriginAndRouteControls(false)}
          <div className="card flat">
            <p className="small muted" style={{ margin: 0 }}>
              Area: {areaName} ({targetLat.toFixed(3)}, {targetLng.toFixed(3)})
            </p>
          </div>
        </>
      )}

      <div className="card flat stack" style={{ gap: '.75rem' }}>
        <div className="row between" style={{ gap: '.6rem', flexWrap: 'wrap' }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
            <Compass size={16} color="var(--gold-2)" />
            Real-Time Neighbourhood Intel (Google Maps)
          </strong>
          <div className="row" style={{ gap: '.35rem', flexWrap: 'wrap' }}>
            {[
              { label: 'Transit & Trotro', query: 'nearest trotro stops, junctions & main roads' },
              { label: 'Hospitals', query: 'hospitals, clinics & pharmacies nearby' },
              { label: 'Markets & Shops', query: 'markets, supermarkets & ATMs nearby' },
              { label: 'Schools', query: 'schools & universities nearby' },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                className={`btn btn-sm ${nearbyTopic === item.query ? 'btn-primary' : 'btn-ghost'}`}
                disabled={nearbyBusy}
                onClick={() => void askMapsGrounding(item.query, 'nearby')}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <form
          className="gmp-live-ask-row"
          onSubmit={(e) => {
            e.preventDefault()
            const q = customAsk.trim()
            if (!q) return
            void askMapsGrounding(q, 'nearby')
          }}
        >
          <input
            type="text"
            className="input"
            placeholder={`Ask real-time info about ${p.neighbourhood || p.city || 'this area'} (e.g. traffic to Circle, ECG office, banks)…`}
            value={customAsk}
            onChange={(e) => setCustomAsk(e.target.value)}
            aria-label="Ask real-time Google Maps question about this area"
          />
          <button
            type="submit"
            className="btn btn-gold btn-sm"
            disabled={nearbyBusy || !customAsk.trim()}
          >
            <Send size={14} /> Check Live
          </button>
        </form>

        {nearbyBusy && <p className="small muted" style={{ margin: 0 }}>Fetching live Google Maps data…</p>}
        {nearbyError && <div className="alert bad">{nearbyError}</div>}
        {nearbyData && (
          <div className="stack" style={{ gap: '.65rem' }}>
            <div className="small" style={{ whiteSpace: 'pre-line', lineHeight: 1.55 }}>
              {nearbyData.answer}
            </div>
            {nearbyData.mapSources.length > 0 && (
              <div className="gmp-sources-grid">
                {nearbyData.mapSources.map((src, idx) => (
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
                    <span className="small">View on Google Maps →</span>
                  </a>
                ))}
              </div>
            )}
            <span className="hint">
              Live Google Maps intelligence
              {nearbyData.updatedAt
                ? ` · Updated ${new Date(nearbyData.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                : ''}.
              Always confirm exact viewing landmarks with the landlord before travelling.
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

export function LandlordLocationPicker({
  lat,
  lng,
  city,
  onPick,
}: {
  lat: number | ''
  lng: number | ''
  city?: string
  onPick: (coords: { lat: number; lng: number; suggestedAddress?: string }) => void
}) {
  const { setMapsQuotaIssue } = useAccessibility()
  const hasPin =
    lat !== '' && lng !== '' && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng))
  const fallbackCenter = cityCoordsFor(city) ?? ACCRA_DEFAULT
  const center = hasPin ? { lat: Number(lat), lng: Number(lng) } : fallbackCenter

  if (!MAPS_API_KEY) return null

  return (
    <div className="stack" style={{ marginTop: '1rem', gap: '.65rem' }}>
      <APIProvider
        apiKey={MAPS_API_KEY}
        region="GH"
        language="en"
        libraries={['marker', 'places']}
        onError={() => setMapsQuotaIssue('Google Maps picker encountered an issue.')}
      >
        <GhanaPlaceSearchBox
          placeholder="Search street, area, or landmark in Ghana to jump the pin"
          onSelectPlace={(pl) =>
            onPick({
              lat: Number(pl.lat.toFixed(6)),
              lng: Number(pl.lng.toFixed(6)),
              suggestedAddress: pl.address,
            })
          }
        />
        <div className="gmp-map-canvas small-map">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            colorScheme="DARK"
            defaultCenter={center}
            defaultZoom={hasPin ? 15 : 12}
            gestureHandling="greedy"
            internalUsageAttributionIds={ATTRIBUTION_IDS}
            onClick={(ev) => {
              const ll = ev.detail.latLng
              if (ll) {
                onPick({
                  lat: Number(ll.lat.toFixed(6)),
                  lng: Number(ll.lng.toFixed(6)),
                })
              }
            }}
          >
            <CameraController centerLat={center.lat} centerLng={center.lng} zoom={hasPin ? 15 : 12} />
            {hasPin && (
              <AdvancedMarker
                position={{ lat: Number(lat), lng: Number(lng) }}
                title="Property location"
              >
                <Pin background="#123C32" borderColor="#D4A84F" glyphColor="#D4A84F" />
              </AdvancedMarker>
            )}
          </GoogleMap>
        </div>
        <span className="hint">
          Tap anywhere on the map or search an area above to set your property coordinates accurately.
        </span>
      </APIProvider>
    </div>
  )
}

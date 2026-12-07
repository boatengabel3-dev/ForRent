import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Circle, Compass, PlayCircle, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useRegion } from '../../context/RegionContext'
import { isConfigured, supabase } from '../../lib/supabase'
import { useEntitled, useSavedIds } from '../../lib/hooks'
import { useTour } from './useTour'

interface ChecklistStep {
  id: string
  title: string
  sub: string
  done: boolean
  to: string
}

export function GettingStarted() {
  const { profile } = useAuth()
  const { selectedRegion } = useRegion()
  const { entitled } = useEntitled()
  const { ids: savedIds } = useSavedIds()
  const { checklistDismissed, dismissChecklist, startTour } = useTour()

  const isTenant = profile?.role === 'tenant'
  const isLandlord = profile?.role === 'landlord'

  const tenantInquiry = useQuery({
    queryKey: ['gs-tenant-inquiry', profile?.id],
    enabled: Boolean(isConfigured && profile?.id && isTenant),
    staleTime: 60_000,
    queryFn: async () => {
      const { count } = await supabase
        .from('property_inquiries')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', profile!.id)
      return (count ?? 0) > 0
    },
  })

  const landlordState = useQuery({
    queryKey: ['gs-landlord-state', profile?.id],
    enabled: Boolean(isConfigured && profile?.id && isLandlord),
    staleTime: 60_000,
    queryFn: async () => {
      const [llRes, propRes] = await Promise.all([
        supabase
          .from('landlord_profiles')
          .select('id_document_path, verification_status')
          .eq('landlord_id', profile!.id)
          .maybeSingle(),
        supabase
          .from('properties')
          .select('id, listing_paid, listing_status')
          .eq('landlord_id', profile!.id)
          .limit(20),
      ])
      const props = propRes.data ?? []
      return {
        hasIdDoc: Boolean(llRes.data?.id_document_path),
        hasProperty: props.length > 0,
        hasPaidListing: props.some(
          (p: any) =>
            Boolean(p.listing_paid) ||
            ['pending_approval', 'published', 'rented'].includes(p.listing_status),
        ),
      }
    },
  })

  if (!profile || (!isTenant && !isLandlord) || checklistDismissed) return null

  const items: ChecklistStep[] = isTenant
    ? [
        {
          id: 't-profile',
          title: 'Complete your phone & profile',
          sub: profile.phone ? `Phone added: ${profile.phone}` : 'Add your phone for landlord callbacks',
          done: Boolean(profile.full_name?.trim() && profile.phone?.trim()),
          to: '/settings',
        },
        {
          id: 't-region',
          title: 'Choose your Ghana region',
          sub: selectedRegion ? `Filtering around ${selectedRegion}` : 'Pick a region or browse all 16',
          done: Boolean(selectedRegion),
          to: '/regions',
        },
        {
          id: 't-saved',
          title: 'Save a house you like',
          sub: savedIds.length > 0 ? `${savedIds.length} home(s) bookmarked` : 'Tap Save on any listing card',
          done: savedIds.length > 0,
          to: '/explore',
        },
        {
          id: 't-book',
          title: 'Unlock landlord contact or book',
          sub: entitled ? 'Access Pass active' : 'Pay only when ready to view or talk',
          done: Boolean(entitled || tenantInquiry.data),
          to: '/explore',
        },
      ]
    : [
        {
          id: 'l-profile',
          title: 'Complete landlord profile',
          sub: profile.phone ? `Phone added: ${profile.phone}` : 'Add your phone for tenant viewings',
          done: Boolean(profile.full_name?.trim() && profile.phone?.trim()),
          to: '/settings',
        },
        {
          id: 'l-id',
          title: 'Upload ID for admin review',
          sub: landlordState.data?.hasIdDoc ? 'ID submitted privately' : 'Optional document for Verified badge',
          done: Boolean(landlordState.data?.hasIdDoc),
          to: '/settings',
        },
        {
          id: 'l-prop',
          title: 'Add your first property',
          sub: landlordState.data?.hasProperty ? 'Property draft created' : 'Add photos, location & GH₵ rent',
          done: Boolean(landlordState.data?.hasProperty),
          to: '/landlord/properties/new',
        },
        {
          id: 'l-pay',
          title: 'Settle listing fee & submit',
          sub: landlordState.data?.hasPaidListing ? 'Listing submitted for review' : 'Complete Paystack checkout',
          done: Boolean(landlordState.data?.hasPaidListing),
          to: '/landlord/properties',
        },
      ]

  const completedCount = items.filter((i) => i.done).length
  const pct = Math.round((completedCount / items.length) * 100)

  return (
    <section className="gs-card" aria-label="Getting started checklist">
      <div className="gs-head">
        <div>
          <h3 className="gs-title">
            <Compass size={18} color="var(--gold-2)" />
            Getting Started Checklist ({completedCount}/{items.length})
          </h3>
          <p className="gs-sub">
            {completedCount === items.length
              ? 'Everything is set up. You can dismiss this card whenever you like.'
              : isTenant
                ? 'Quick steps to explore homes safely and book your first viewing.'
                : 'Quick steps to publish a trusted property listing on ForRent.'}
          </p>
        </div>

        <div className="gs-actions">
          <button type="button" className="btn btn-gold btn-sm" onClick={() => startTour()}>
            <PlayCircle size={14} />
            Take guided tour
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={dismissChecklist}
            aria-label="Dismiss getting started checklist"
          >
            <X size={14} />
            Dismiss
          </button>
        </div>
      </div>

      <div className="gs-progress-row">
        <div className="gs-progress-bar" aria-hidden="true">
          <div className="gs-progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <span className="small muted" style={{ fontWeight: 700 }}>
          {pct}%
        </span>
      </div>

      <div className="gs-items">
        {items.map((step) => (
          <Link key={step.id} to={step.to} className={`gs-item${step.done ? ' done' : ''}`}>
            {step.done ? (
              <CheckCircle2 size={18} color="var(--ok)" style={{ flexShrink: 0, marginTop: 2 }} />
            ) : (
              <Circle size={18} color="var(--grey)" style={{ flexShrink: 0, marginTop: 2 }} />
            )}
            <span className="gs-item-copy">
              <strong>{step.title}</strong>
              <span>{step.sub}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

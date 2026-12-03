import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useEntitled } from '../../lib/hooks'
import { Empty, PropertyCardSkeleton } from '../../components/Common'
import { PropertyCard, toCard } from '../../components/PropertyCard'

export default function Tenant({ page }: { page?: string }) {
  void page
  return <Saved />
}

function Saved() {
  const { profile } = useAuth()
  const { entitled } = useEntitled()
  const q = useQuery({
    queryKey: ['saved-list', profile?.id, entitled],
    queryFn: async () => {
      const { data } = await supabase
        .from('saved_properties')
        .select(
          'property_id, properties(id,title,property_type,region,city,neighbourhood,monthly_rent,bedrooms,bathrooms,availability_status,landlord_verified,is_seed,listing_status,property_images(image_url,is_cover,display_order))',
        )
        .order('created_at', { ascending: false })
      return (data ?? [])
        .map((r: any) => r.properties)
        .filter(Boolean)
        .filter((p: any) => p.listing_status === 'published')
        .map(toCard)
    },
  })
  if (q.isLoading) return <PropertyCardSkeleton count={3} />
  return (
    <>
      {!entitled && (
        <div className="alert">
          Your saved listings are hidden while search access is inactive.{' '}
          <Link to="/pay">Unlock access</Link>
        </div>
      )}
      {q.data?.length ? (
        <div className="grid cards">
          {q.data.map((p) => (
            <PropertyCard key={p.id} p={p} />
          ))}
        </div>
      ) : (
        <Empty title="Nothing saved yet">
          <p>Tap the heart on a property to keep it here.</p>
          <Link className="btn btn-primary" to="/explore">
            <Search size={16} />
            Find a house
          </Link>
        </Empty>
      )}
    </>
  )
}

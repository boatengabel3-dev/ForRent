export const TENANT_FEE_FALLBACK = 10000 // pesewas, display fallback only. The server decides the real amount.
export const LANDLORD_FEE_FALLBACK = 20000

export const REGIONS = ['Greater Accra', 'Ashanti', 'Western', 'Western North', 'Central', 'Eastern', 'Volta', 'Oti', 'Northern', 'Savannah', 'North East', 'Upper East', 'Upper West', 'Bono', 'Bono East', 'Ahafo']

export const FEATURED_CITIES = [
  { city: 'Accra', region: 'Greater Accra' }, { city: 'Kumasi', region: 'Ashanti' }, { city: 'Sunyani', region: 'Bono' },
  { city: 'Cape Coast', region: 'Central' }, { city: 'Takoradi', region: 'Western' }, { city: 'Tamale', region: 'Northern' },
  { city: 'Koforidua', region: 'Eastern' }, { city: 'Ho', region: 'Volta' }, { city: 'Obuasi', region: 'Ashanti' }, { city: 'Tema', region: 'Greater Accra' },
]

export const PROPERTY_TYPES = [
  { value: 'single_room', label: 'Single room' }, { value: 'chamber_hall', label: 'Chamber and hall' },
  { value: 'chamber_hall_self_contained', label: 'Chamber and hall self-contained' }, { value: 'one_bedroom', label: 'One-bedroom apartment' },
  { value: 'two_bedroom', label: 'Two-bedroom apartment' }, { value: 'three_bedroom', label: 'Three-bedroom apartment' },
  { value: 'detached_house', label: 'Detached house' }, { value: 'semi_detached_house', label: 'Semi-detached house' },
  { value: 'storey_building', label: 'Storey building' }, { value: 'hostel', label: 'Hostel accommodation' }, { value: 'shared', label: 'Shared accommodation' },
]
export const typeLabel = (v: string) => PROPERTY_TYPES.find((t) => t.value === v)?.label ?? v

export const FACILITIES = ['Air conditioning', 'Tiled floor', 'Pre-paid meter', 'Borehole', 'Water tank', 'Wardrobe', 'Balcony', 'Garden', 'Fenced compound', 'Gated community', 'CCTV', 'Internet ready', 'Near campus', 'Near main road']

export const LISTING_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft', awaiting_payment: 'Awaiting payment', pending_approval: 'Pending approval', approved: 'Approved', rejected: 'Rejected',
  changes_requested: 'Changes requested', published: 'Published', rented: 'Rented', expired: 'Expired', removed: 'Removed',
}
export const statusTone = (s: string) => (['published', 'successful', 'active', 'verified', 'resolved', 'approved'].includes(s) ? 'ok'
  : ['rejected', 'failed', 'removed', 'suspended', 'expired', 'abandoned'].includes(s) ? 'bad'
  : ['pending', 'pending_approval', 'awaiting_payment', 'changes_requested', 'open', 'reviewing'].includes(s) ? 'warn' : '')

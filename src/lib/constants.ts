export const TENANT_FEE_FALLBACK = 10000 // pesewas, display fallback only. The server decides the real amount.
export const LANDLORD_FEE_FALLBACK = 20000

export const REGIONS = ['Greater Accra', 'Ashanti', 'Western', 'Western North', 'Central', 'Eastern', 'Volta', 'Oti', 'Northern', 'Savannah', 'North East', 'Upper East', 'Upper West', 'Bono', 'Bono East', 'Ahafo']

export const GHANA_REGIONS_INFO: {
  name: string
  capital: string
  zone: 'Coastal' | 'Forest & Middle' | 'Northern'
  areas: string
}[] = [
  { name: 'Greater Accra', capital: 'Accra', zone: 'Coastal', areas: 'East Legon, Tema, Cantonments, Madina' },
  { name: 'Ashanti', capital: 'Kumasi', zone: 'Forest & Middle', areas: 'Ahodwo, Adum, KNUST, Obuasi' },
  { name: 'Western', capital: 'Sekondi-Takoradi', zone: 'Coastal', areas: 'Beach Road, Anaji, Tarkwa' },
  { name: 'Western North', capital: 'Sefwi Wiawso', zone: 'Forest & Middle', areas: 'Sefwi Wiawso, Bibiani, Juaboso' },
  { name: 'Central', capital: 'Cape Coast', zone: 'Coastal', areas: 'Bakaano, UCC, Kasoa, Winneba' },
  { name: 'Eastern', capital: 'Koforidua', zone: 'Forest & Middle', areas: 'Koforidua, Aburi, Nkawkaw, Akosombo' },
  { name: 'Volta', capital: 'Ho', zone: 'Coastal', areas: 'Ho, Hohoe, Kpando, Sogakope' },
  { name: 'Oti', capital: 'Dambai', zone: 'Forest & Middle', areas: 'Dambai, Jasikan, Nkwanta' },
  { name: 'Northern', capital: 'Tamale', zone: 'Northern', areas: 'Tamale, Savelugu, Yendi' },
  { name: 'Savannah', capital: 'Damongo', zone: 'Northern', areas: 'Damongo, Bole, Salaga' },
  { name: 'North East', capital: 'Nalerigu', zone: 'Northern', areas: 'Nalerigu, Walewale, Gambaga' },
  { name: 'Upper East', capital: 'Bolgatanga', zone: 'Northern', areas: 'Bolgatanga, Navrongo, Bawku' },
  { name: 'Upper West', capital: 'Wa', zone: 'Northern', areas: 'Wa, Lawra, Tumu' },
  { name: 'Bono', capital: 'Sunyani', zone: 'Forest & Middle', areas: 'Sunyani, Berekum, Dormaa Ahenkro' },
  { name: 'Bono East', capital: 'Techiman', zone: 'Forest & Middle', areas: 'Techiman, Kintampo, Nkoranza' },
  { name: 'Ahafo', capital: 'Goaso', zone: 'Forest & Middle', areas: 'Goaso, Bechem, Kenyasi' },
]

export const FEATURED_CITIES = [
  { city: 'Accra', region: 'Greater Accra' }, { city: 'Kumasi', region: 'Ashanti' }, { city: 'Sunyani', region: 'Bono' },
  { city: 'Cape Coast', region: 'Central' }, { city: 'Takoradi', region: 'Western' }, { city: 'Tamale', region: 'Northern' },
  { city: 'Koforidua', region: 'Eastern' }, { city: 'Ho', region: 'Volta' }, { city: 'Obuasi', region: 'Ashanti' }, { city: 'Tema', region: 'Greater Accra' },
]

export const GHANA_LANDMARKS = [
  { id: 'ug_legon', name: 'University of Ghana, Legon', city: 'Accra', lat: 5.6506, lng: -0.187 },
  { id: 'accra_mall', name: 'Accra Mall (Tetteh Quarshie)', city: 'Accra', lat: 5.6228, lng: -0.1733 },
  { id: 'kotoka', name: 'Kotoka International Airport', city: 'Accra', lat: 5.6052, lng: -0.1668 },
  { id: 'circle', name: 'Kwame Nkrumah Circle', city: 'Accra', lat: 5.5718, lng: -0.2141 },
  { id: 'madina', name: 'Madina Market', city: 'Accra', lat: 5.6769, lng: -0.1636 },
  { id: 'knust', name: 'KNUST Campus, Kumasi', city: 'Kumasi', lat: 6.6745, lng: -1.5716 },
  { id: 'kejetia', name: 'Kejetia / Adum Central, Kumasi', city: 'Kumasi', lat: 6.6975, lng: -1.6224 },
  { id: 'ucc', name: 'University of Cape Coast', city: 'Cape Coast', lat: 5.1155, lng: -1.2909 },
  { id: 'takoradi_circle', name: 'Takoradi Market Circle', city: 'Takoradi', lat: 4.8975, lng: -1.7556 },
  { id: 'sunyani_airport', name: 'Sunyani Airport', city: 'Sunyani', lat: 7.3618, lng: -2.3288 },
  { id: 'tamale_central', name: 'Tamale Central Market', city: 'Tamale', lat: 9.4034, lng: -0.8424 },
] as const

export const RENT_PERIODS = [
  { value: 'month', label: 'Per Month' },
  { value: 'year', label: 'Per Year' },
  { value: 'week', label: 'Per Week' },
] as const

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

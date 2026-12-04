export type Role = 'tenant' | 'landlord' | 'admin'
export type RentPeriod = 'month' | 'year' | 'week'

export interface Profile {
  id: string
  full_name: string
  email: string
  phone: string | null
  avatar_url: string | null
  role: Role
  account_status: 'active' | 'suspended'
  role_locked: boolean
  created_at: string
}

export interface PropertyCardData {
  id: string
  title: string
  property_type: string
  region: string
  city: string
  neighbourhood?: string | null
  district?: string | null
  monthly_rent: number
  rent_period?: RentPeriod
  utilities_note?: string | null
  latitude?: number | null
  longitude?: number | null
  is_approx_coords?: boolean
  bedrooms: number
  bathrooms: number
  availability_status: string
  landlord_verified: boolean
  is_seed?: boolean
  cover_url?: string | null
  furnished?: string
}

export interface Payment {
  id: string
  user_id: string
  property_id: string | null
  payment_type: 'tenant_subscription' | 'property_listing'
  amount: number
  currency: string
  reference: string
  paystack_reference: string | null
  status: string
  refund_status: string
  verified_at: string | null
  created_at: string
}

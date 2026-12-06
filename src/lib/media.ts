import heroResidence from '../assets/images/hero_ghana_residence_1796242862384.jpg'
import authInterior from '../assets/images/auth_accra_interior_1796242863907.jpg'
import tenantApartment from '../assets/images/card_tenant_apartment_1796242864929.jpg'
import landlordExterior from '../assets/images/card_landlord_exterior_1796242864663.jpg'
import coastalVilla from '../assets/images/property_coastal_villa_1796242865004.jpg'
import courtyardHome from '../assets/images/property_courtyard_home_1796242865469.jpg'
import mapAerialPreview from '../assets/images/ghana_map_aerial_preview_1796595451211.jpg'
import forRentLogoBlended from '../assets/images/forrent_logo_blended.png'
import type { PropertyCardData } from './types'

const envOr = (envVal: unknown, fallback: string) =>
  typeof envVal === 'string' && envVal.trim().length > 0 ? envVal.trim() : fallback

export const MEDIA = {
  heroResidence: envOr(import.meta.env.VITE_HERO_IMAGE_URL, heroResidence),
  authInterior: envOr(import.meta.env.VITE_SIGNUP_IMAGE_URL, authInterior),
  tenantCard: envOr(import.meta.env.VITE_TENANT_CARD_IMAGE_URL, tenantApartment),
  landlordCard: envOr(import.meta.env.VITE_LANDLORD_CARD_IMAGE_URL, landlordExterior),
  coastalVilla,
  courtyardHome,
  mapPreview: mapAerialPreview,
  logo: forRentLogoBlended,
}

const CITY_PHOTO_MAP: Record<string, string> = {
  Accra: heroResidence,
  Tema: landlordExterior,
  Kumasi: courtyardHome,
  Obuasi: courtyardHome,
  'Cape Coast': coastalVilla,
  Takoradi: coastalVilla,
  Sunyani: tenantApartment,
  Tamale: courtyardHome,
  Koforidua: landlordExterior,
  Ho: coastalVilla,
}

export function getCityImage(city: string): string {
  return CITY_PHOTO_MAP[city] ?? heroResidence
}

export interface ShowcaseProperty extends PropertyCardData {
  district: string
  address: string
  toilets: number
  kitchen: string
  furnished: 'furnished' | 'semi_furnished' | 'unfurnished'
  water: boolean
  electricity: boolean
  security: boolean
  parking: boolean
  facilities: string[]
  advance_months: number
  agency_fee: number
  utilities_note: string
  available_from: string
  published_at: string
  description: string
  images: { id: string; image_url: string }[]
  landlord: {
    name: string
    verified: boolean
    member_since: string
    avatar_url?: string | null
    phone: string
    email: string
  }
}

export const SHOWCASE_PROPERTIES: ShowcaseProperty[] = [
  {
    id: 'showcase-accra-east-legon',
    title: 'Two-Bedroom Furnished Residence',
    property_type: 'two_bedroom',
    region: 'Greater Accra',
    city: 'Accra',
    district: 'Ayawaso West',
    neighbourhood: 'East Legon',
    address: '14 Boundary Road Extension, East Legon',
    latitude: 5.6358,
    longitude: -0.1558,
    monthly_rent: 320000,
    rent_period: 'month',
    bedrooms: 2,
    bathrooms: 2,
    toilets: 3,
    kitchen: 'private',
    furnished: 'furnished',
    availability_status: 'available',
    landlord_verified: true,
    is_seed: true,
    cover_url: tenantApartment,
    water: true,
    electricity: true,
    security: true,
    parking: true,
    facilities: ['Air conditioning', 'Balcony', 'Gated community', 'Water tank', 'Pre-paid meter'],
    advance_months: 12,
    agency_fee: 0,
    utilities_note: 'ECG pre-paid meter and dedicated Ghana Water connection with polytank backup.',
    available_from: '2026-01-15',
    published_at: '2026-01-10',
    description:
      'Bright, airy two-bedroom apartment in a quiet gated residence in East Legon. Features en-suite bedrooms, fitted kitchen cabinets, shaded balcony, and 24-hour security gate access.',
    images: [
      { id: 'img-1a', image_url: tenantApartment },
      { id: 'img-1b', image_url: authInterior },
      { id: 'img-1c', image_url: heroResidence },
    ],
    landlord: {
      name: 'Kwame Mensah',
      verified: true,
      member_since: '2025-03-14',
      phone: '+233244001122',
      email: 'kwame.mensah@forrent-listings.example',
    },
  },
  {
    id: 'showcase-cape-coast-villa',
    title: 'Palm Veranda Coastal Bungalow',
    property_type: 'detached_house',
    region: 'Central',
    city: 'Cape Coast',
    district: 'Cape Coast Metro',
    neighbourhood: 'Bakaano',
    address: '8 Ocean Breeze Lane, Bakaano',
    latitude: 5.1053,
    longitude: -1.2466,
    monthly_rent: 240000,
    rent_period: 'month',
    bedrooms: 3,
    bathrooms: 2,
    toilets: 3,
    kitchen: 'private',
    furnished: 'semi_furnished',
    availability_status: 'available',
    landlord_verified: true,
    is_seed: true,
    cover_url: coastalVilla,
    water: true,
    electricity: true,
    security: true,
    parking: true,
    facilities: ['Garden', 'Fenced compound', 'Borehole', 'Water tank', 'Near main road'],
    advance_months: 12,
    agency_fee: 0,
    utilities_note: 'Independent ECG meter plus borehole water storage.',
    available_from: '2026-01-20',
    published_at: '2026-01-12',
    description:
      'Breezy three-bedroom detached home overlooking the palms near Cape Coast town centre. Large covered veranda, walled compound with parking for three cars, and shaded garden space.',
    images: [
      { id: 'img-2a', image_url: coastalVilla },
      { id: 'img-2b', image_url: authInterior },
    ],
    landlord: {
      name: 'Efua Boateng',
      verified: true,
      member_since: '2025-05-02',
      phone: '+233208112233',
      email: 'efua.boateng@forrent-listings.example',
    },
  },
  {
    id: 'showcase-kumasi-ahodwo',
    title: 'Terracotta Courtyard Chamber & Hall',
    property_type: 'chamber_hall_self_contained',
    region: 'Ashanti',
    city: 'Kumasi',
    district: 'Kumasi Metro',
    neighbourhood: 'Ahodwo',
    address: '22 Royal Palm Close, Ahodwo',
    latitude: 6.6669,
    longitude: -1.6177,
    monthly_rent: 160000,
    rent_period: 'month',
    bedrooms: 1,
    bathrooms: 1,
    toilets: 1,
    kitchen: 'private',
    furnished: 'unfurnished',
    availability_status: 'available',
    landlord_verified: true,
    is_seed: true,
    cover_url: courtyardHome,
    water: true,
    electricity: true,
    security: false,
    parking: true,
    facilities: ['Tiled floor', 'Pre-paid meter', 'Fenced compound', 'Water tank'],
    advance_months: 12,
    agency_fee: 0,
    utilities_note: 'Separate pre-paid meter; compound maintenance included.',
    available_from: '2026-02-01',
    published_at: '2026-01-14',
    description:
      'Well-kept chamber and hall self-contained unit inside a peaceful terracotta courtyard house in Ahodwo. Cool cross-ventilation, private kitchen and bath, and easy access to main roads.',
    images: [
      { id: 'img-3a', image_url: courtyardHome },
      { id: 'img-3b', image_url: landlordExterior },
    ],
    landlord: {
      name: 'Yaw Osei',
      verified: true,
      member_since: '2025-04-18',
      phone: '+233543334455',
      email: 'yaw.osei@forrent-listings.example',
    },
  },
  {
    id: 'showcase-accra-cantonments',
    title: 'Sunlit One-Bedroom Loft Apartment',
    property_type: 'one_bedroom',
    region: 'Greater Accra',
    city: 'Accra',
    district: 'La Dade-Kotopon',
    neighbourhood: 'Cantonments',
    address: '5 Jasmine Street, Cantonments',
    latitude: 5.5731,
    longitude: -0.1753,
    monthly_rent: 380000,
    rent_period: 'month',
    bedrooms: 1,
    bathrooms: 1,
    toilets: 2,
    kitchen: 'private',
    furnished: 'furnished',
    availability_status: 'available',
    landlord_verified: true,
    is_seed: true,
    cover_url: authInterior,
    water: true,
    electricity: true,
    security: true,
    parking: true,
    facilities: ['Air conditioning', 'Internet ready', 'CCTV', 'Gated community', 'Wardrobe'],
    advance_months: 6,
    agency_fee: 0,
    utilities_note: 'Backup generator available; pre-paid electricity.',
    available_from: '2026-01-10',
    published_at: '2026-01-15',
    description:
      'Warm contemporary one-bedroom apartment filled with natural daylight, timber accents, and a private work nook. Ideal for professionals seeking serene city living in Cantonments.',
    images: [
      { id: 'img-4a', image_url: authInterior },
      { id: 'img-4b', image_url: tenantApartment },
    ],
    landlord: {
      name: 'Abena Darko',
      verified: true,
      member_since: '2024-11-08',
      phone: '+233245667788',
      email: 'abena.darko@forrent-listings.example',
    },
  },
  {
    id: 'showcase-tema-community-11',
    title: 'Modern Three-Bedroom Family Home',
    property_type: 'semi_detached_house',
    region: 'Greater Accra',
    city: 'Tema',
    district: 'Tema Metro',
    neighbourhood: 'Community 11',
    address: '19 Harbour View Crescent, Community 11',
    latitude: 5.6689,
    longitude: -0.0085,
    monthly_rent: 280000,
    rent_period: 'month',
    bedrooms: 3,
    bathrooms: 3,
    toilets: 4,
    kitchen: 'private',
    furnished: 'unfurnished',
    availability_status: 'available',
    landlord_verified: false,
    is_seed: true,
    cover_url: landlordExterior,
    water: true,
    electricity: true,
    security: true,
    parking: true,
    facilities: ['Fenced compound', 'Tiled floor', 'Wardrobe', 'Water tank', 'Near main road'],
    advance_months: 12,
    agency_fee: 0,
    utilities_note: 'Individual Ghana Water and ECG meters installed.',
    available_from: '2026-02-01',
    published_at: '2026-01-16',
    description:
      'Spacious semi-detached family residence in Tema Community 11 with paved driveway, generous bedrooms, fitted wardrobes, and secure perimeter fencing.',
    images: [
      { id: 'img-5a', image_url: landlordExterior },
      { id: 'img-5b', image_url: heroResidence },
    ],
    landlord: {
      name: 'Kofi Tetteh',
      verified: false,
      member_since: '2025-07-22',
      phone: '+233277889900',
      email: 'kofi.tetteh@forrent-listings.example',
    },
  },
  {
    id: 'showcase-takoradi-beach-road',
    title: 'Executive Garden Suite Apartment',
    property_type: 'three_bedroom',
    region: 'Western',
    city: 'Takoradi',
    district: 'Sekondi-Takoradi Metro',
    neighbourhood: 'Beach Road',
    address: '31 Chapel Hill Road, Takoradi',
    latitude: 4.8886,
    longitude: -1.7554,
    monthly_rent: 350000,
    rent_period: 'month',
    bedrooms: 3,
    bathrooms: 2,
    toilets: 3,
    kitchen: 'private',
    furnished: 'semi_furnished',
    availability_status: 'available',
    landlord_verified: true,
    is_seed: true,
    cover_url: heroResidence,
    water: true,
    electricity: true,
    security: true,
    parking: true,
    facilities: ['Air conditioning', 'Balcony', 'CCTV', 'Gated community', 'Garden'],
    advance_months: 12,
    agency_fee: 0,
    utilities_note: 'Includes shared security and compound upkeep.',
    available_from: '2026-01-18',
    published_at: '2026-01-17',
    description:
      'Modern architectural residence along Takoradi Beach Road offering landscaped gardens, covered parking, airy living areas, and close proximity to schools and shops.',
    images: [
      { id: 'img-6a', image_url: heroResidence },
      { id: 'img-6b', image_url: coastalVilla },
    ],
    landlord: {
      name: 'Nana Eshun',
      verified: true,
      member_since: '2025-01-19',
      phone: '+233202445566',
      email: 'nana.eshun@forrent-listings.example',
    },
  },
]

export function findShowcaseProperty(id?: string): ShowcaseProperty | undefined {
  return SHOWCASE_PROPERTIES.find((p) => p.id === id)
}

export const SHOWCASE_SPACES = SHOWCASE_PROPERTIES.slice(0, 3)

import { ghs } from '../../lib/format'
import {
  LANDLORD_FEE_FALLBACK,
  TENANT_FEE_FALLBACK,
} from '../../lib/constants'
import { TOUR_ANCHORS, tourSel } from './anchors'

const SUBSCRIPTION_DAYS_FALLBACK = 30
const LISTING_DAYS_FALLBACK = 30

export const TOUR_VERSION = 1

export type TourRole = 'tenant' | 'landlord' | 'admin'
export type TourId = TourRole | 'explore_filters' | 'add_property'

export interface TourStep {
  id: string
  /** CSS selector(s). When multiple selectors are comma-separated, the first visible target is anchored. */
  target: string
  title: string
  body: string
  /** Route to open automatically when stepping onto this step. */
  route?: string
  placement?: 'auto' | 'top' | 'bottom' | 'left' | 'right'
}

export interface TourConfig {
  id: TourId
  role: TourRole
  title: string
  steps: TourStep[]
}

export interface LiveTourSettings {
  tenantFeePesewas?: number
  landlordFeePesewas?: number
  subscriptionDays?: number
  listingDays?: number
}

export function buildTours(settings?: LiveTourSettings): Record<TourId, TourConfig> {
  const tFee = ghs(Number(settings?.tenantFeePesewas ?? TENANT_FEE_FALLBACK))
  const lFee = ghs(Number(settings?.landlordFeePesewas ?? LANDLORD_FEE_FALLBACK))
  const subDays = Number(settings?.subscriptionDays ?? SUBSCRIPTION_DAYS_FALLBACK)
  const listDays = Number(settings?.listingDays ?? LISTING_DAYS_FALLBACK)

  return {
    tenant: {
      id: 'tenant',
      role: 'tenant',
      title: 'Tenant Platform Tour',
      steps: [
        {
          id: 'tenant-home-map',
          target: tourSel(TOUR_ANCHORS.HOME_HERO_MAP),
          route: '/home',
          title: 'Home & Region Map',
          body: 'This is Home. View houses in your chosen region or open the interactive Ghana map.',
          placement: 'bottom',
        },
        {
          id: 'tenant-explore-search',
          target: tourSel(TOUR_ANCHORS.EXPLORE_SEARCH),
          route: '/explore',
          title: 'Explore & Filter Freely',
          body: 'Here on Explore, search by city, room type, bedrooms, or GH₵ budget before paying anything.',
          placement: 'bottom',
        },
        {
          id: 'tenant-property-card',
          target: `${tourSel(TOUR_ANCHORS.PROPERTY_CARD)}, ${tourSel(TOUR_ANCHORS.EXPLORE_RESULTS)}`,
          route: '/explore',
          title: 'Inspect Any House First',
          body: 'Tap any house to inspect photos, rooms, and facilities, or tap Book Viewing when ready.',
          placement: 'right',
        },
        {
          id: 'tenant-saved',
          target: tourSel(TOUR_ANCHORS.SAVED_PAGE_MAIN),
          route: '/saved',
          title: 'Your Saved Properties Page',
          body: 'Homes you heart stay here on Saved so you can compare rent and neighbourhoods anytime.',
          placement: 'bottom',
        },
        {
          id: 'tenant-ai-chat',
          target: tourSel(TOUR_ANCHORS.AI_CHAT_MAIN),
          route: '/ai-chat',
          title: 'ForRent AI Chat (Twi & English)',
          body: 'Ask questions in English or Asante Twi here, and use AI Audio above anytime to mute voice.',
          placement: 'bottom',
        },
        {
          id: 'tenant-alerts',
          target: tourSel(TOUR_ANCHORS.NOTIFICATIONS_MAIN),
          route: '/notifications',
          title: 'Alerts & Booking Updates',
          body: 'All landlord replies, viewing confirmations, and Paystack receipts appear on Alerts.',
          placement: 'bottom',
        },
        {
          id: 'tenant-pass-book',
          target: `${tourSel(TOUR_ANCHORS.SETTINGS_ACCESS_CARD)}, ${tourSel(TOUR_ANCHORS.SETTINGS_PROFILE_FORM)}`,
          route: '/settings',
          title: 'Profile & Access Pass',
          body: `Pay ${tFee} (${subDays} days) via Paystack only when ready to message landlords, see GPS, and book.`,
          placement: 'top',
        },
      ],
    },

    landlord: {
      id: 'landlord',
      role: 'landlord',
      title: 'Landlord Workspace Tour',
      steps: [
        {
          id: 'landlord-properties',
          target: `${tourSel(TOUR_ANCHORS.LANDLORD_TABLE)}, ${tourSel(TOUR_ANCHORS.LANDLORD_ADD)}`,
          route: '/landlord/properties',
          title: 'Your Listed Properties',
          body: 'This workspace tracks all your draft, pending, published, and rented property listings.',
          placement: 'bottom',
        },
        {
          id: 'landlord-add-cta',
          target: tourSel(TOUR_ANCHORS.LANDLORD_ADD),
          route: '/landlord/properties',
          title: 'Add a New Property',
          body: `Upload photos, set GH₵ rent, and settle ${lFee} (${listDays} days live after admin review).`,
          placement: 'bottom',
        },
        {
          id: 'landlord-inquiries',
          target: tourSel(TOUR_ANCHORS.LANDLORD_INQUIRIES_MAIN),
          route: '/landlord/inquiries',
          title: 'Interested Tenants & Replies',
          body: 'Here on Interested Tenants, review viewing requests and reply or translate tenant messages.',
          placement: 'bottom',
        },
        {
          id: 'landlord-id-verify',
          target: tourSel(TOUR_ANCHORS.SETTINGS_ID_VERIFY),
          route: '/settings',
          title: 'Optional ID Verification',
          body: 'Upload a private ID on Profile Settings. The Verified badge is added only after admin review.',
          placement: 'top',
        },
        {
          id: 'landlord-ai',
          target: tourSel(TOUR_ANCHORS.AI_CHAT_MAIN),
          route: '/ai-chat',
          title: 'ForRent AI Chat & Mute Control',
          body: 'Get Twi or English help drafting listings anytime, and mute spoken audio at the top right.',
          placement: 'bottom',
        },
      ],
    },

    admin: {
      id: 'admin',
      role: 'admin',
      title: 'Admin Console Tour',
      steps: [
        {
          id: 'admin-kpis',
          target: tourSel(TOUR_ANCHORS.ADMIN_KPIS),
          route: '/admin',
          title: 'Monitor Platform Health',
          body: 'Track users, active access passes, pending listings, and Paystack revenue live.',
          placement: 'bottom',
        },
        {
          id: 'admin-approvals',
          target: tourSel(TOUR_ANCHORS.ADMIN_NAV_APPROVALS),
          route: '/admin',
          title: 'Approve Paid Listings',
          body: 'Review photos and details before listings go live for tenants.',
          placement: 'right',
        },
        {
          id: 'admin-reports',
          target: tourSel(TOUR_ANCHORS.ADMIN_NAV_REPORTS),
          route: '/admin',
          title: 'Handle Flagged Listings',
          body: 'Inspect tenant safety reports and suspend suspicious accounts or properties.',
          placement: 'right',
        },
        {
          id: 'admin-settings',
          target: tourSel(TOUR_ANCHORS.ADMIN_NAV_SETTINGS),
          route: '/admin',
          title: 'Configure Live Fees',
          body: `Currently set to ${tFee} tenant pass (${subDays} days) and ${lFee} listing (${listDays} days).`,
          placement: 'right',
        },
        {
          id: 'admin-tour-analytics',
          target: tourSel(TOUR_ANCHORS.ADMIN_TOUR_ANALYTICS),
          route: '/admin',
          title: 'Measure Onboarding Completion',
          body: 'See tour start, completion, skip rates, drop-off steps, and conversion impact.',
          placement: 'top',
        },
      ],
    },

    explore_filters: {
      id: 'explore_filters',
      role: 'tenant',
      title: 'Search & Filters Mini-Tour',
      steps: [
        {
          id: 'exp-pills',
          target: tourSel(TOUR_ANCHORS.EXPLORE_PILLS),
          route: '/explore',
          title: 'One-tap Quick Filters',
          body: 'Filter by Verified badge, under GH₵2,000, beds, or furnished status in one click.',
          placement: 'bottom',
        },
        {
          id: 'exp-region',
          target: tourSel(TOUR_ANCHORS.EXPLORE_REGION),
          route: '/explore',
          title: 'Switch Ghana Regions Anytime',
          body: 'Jump between your chosen region and all 16 regions across Ghana.',
          placement: 'bottom',
        },
        {
          id: 'exp-filters',
          target: tourSel(TOUR_ANCHORS.EXPLORE_FILTERS),
          route: '/explore',
          title: 'Landmarks & Voice Search',
          body: 'Open Filters for water, parking, security, and distance from Ghana landmarks.',
          placement: 'bottom',
        },
        {
          id: 'exp-map',
          target: tourSel(TOUR_ANCHORS.EXPLORE_MAP_BTN),
          route: '/explore',
          title: 'Switch to Map View',
          body: 'See neighbourhood pins visually and inspect homes on an interactive map.',
          placement: 'left',
        },
      ],
    },

    add_property: {
      id: 'add_property',
      role: 'landlord',
      title: 'Add Property Wizard Tour',
      steps: [
        {
          id: 'wiz-steps',
          target: tourSel(TOUR_ANCHORS.WIZARD_STEPS),
          route: '/landlord/properties/new',
          title: 'Seven Simple Steps',
          body: 'Move smoothly through basics, location, details, photos, rent, payment, and review.',
          placement: 'bottom',
        },
        {
          id: 'wiz-voice',
          target: tourSel(TOUR_ANCHORS.WIZARD_VOICE_BAR),
          route: '/landlord/properties/new',
          title: 'Speak to Auto-fill Details',
          body: 'Describe your property in English or Twi and review the auto-filled fields.',
          placement: 'bottom',
        },
      ],
    },
  }
}

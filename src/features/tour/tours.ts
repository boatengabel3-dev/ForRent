import { ghs } from '../../lib/format'
import {
  LANDLORD_FEE_FALLBACK,
  LISTING_DAYS_FALLBACK,
  SUBSCRIPTION_DAYS_FALLBACK,
  TENANT_FEE_FALLBACK,
} from '../../lib/constants'
import { TOUR_ANCHORS, tourSel } from './anchors'

export const TOUR_VERSION = 1

export type TourRole = 'visitor' | 'tenant' | 'landlord' | 'admin'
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
    visitor: {
      id: 'visitor',
      role: 'visitor',
      title: 'Welcome to ForRent',
      steps: [
        {
          id: 'visitor-welcome',
          target: tourSel(TOUR_ANCHORS.WELCOME_CTA),
          route: '/',
          title: 'Find reviewed homes in Ghana',
          body: 'ForRent connects tenants and landlords across all 16 regions with transparent GH₵ fees.',
          placement: 'bottom',
        },
        {
          id: 'visitor-signup',
          target: tourSel(TOUR_ANCHORS.WELCOME_SIGNUP),
          route: '/',
          title: 'Create a free account',
          body: 'Sign up as a tenant looking for a home or a landlord listing one.',
          placement: 'bottom',
        },
        {
          id: 'visitor-login',
          target: tourSel(TOUR_ANCHORS.WELCOME_LOGIN),
          route: '/',
          title: 'Already have an account?',
          body: 'Sign in anytime to browse houses free, save favourites, and book viewings.',
          placement: 'bottom',
        },
        {
          id: 'visitor-about',
          target: tourSel(TOUR_ANCHORS.WELCOME_ABOUT),
          route: '/',
          title: 'Check how ForRent works',
          body: `Browse homes free. Tenants pay ${tFee} (${subDays} days) only when ready to contact landlords or book.`,
          placement: 'top',
        },
      ],
    },

    tenant: {
      id: 'tenant',
      role: 'tenant',
      title: 'Tenant Platform Tour',
      steps: [
        {
          id: 'tenant-home-map',
          target: tourSel(TOUR_ANCHORS.HOME_HERO_MAP),
          route: '/home',
          title: 'Start with Home & Map',
          body: 'See homes in your region or open the live map across all 16 regions of Ghana.',
          placement: 'bottom',
        },
        {
          id: 'tenant-explore-search',
          target: tourSel(TOUR_ANCHORS.EXPLORE_SEARCH),
          route: '/explore',
          title: 'Search and filter freely',
          body: 'Filter by city, bedrooms, and GH₵ budget for free before paying anything.',
          placement: 'bottom',
        },
        {
          id: 'tenant-property-card',
          target: tourSel(TOUR_ANCHORS.PROPERTY_CARD),
          route: '/explore',
          title: 'Inspect any house first',
          body: 'Open any listing to check photos and facilities, or tap Book Viewing when ready.',
          placement: 'top',
        },
        {
          id: 'tenant-saved',
          target: `${tourSel(TOUR_ANCHORS.NAV_SAVED)}, ${tourSel(TOUR_ANCHORS.MOBILE_NAV_SAVED)}`,
          route: '/saved',
          title: 'Keep favourites in Saved',
          body: 'Heart any property so you can compare monthly rent and neighbourhoods in Saved.',
          placement: 'bottom',
        },
        {
          id: 'tenant-ai-chat',
          target: `${tourSel(TOUR_ANCHORS.NAV_AI_CHAT)}, ${tourSel(TOUR_ANCHORS.MOBILE_NAV_AI_CHAT)}`,
          route: '/home',
          title: 'Ask AI Chat anytime',
          body: 'Tap the lightbulb for help in English or Asante Twi with houses or booking.',
          placement: 'bottom',
        },
        {
          id: 'tenant-alerts',
          target: `${tourSel(TOUR_ANCHORS.NAV_NOTIFICATIONS)}, ${tourSel(TOUR_ANCHORS.MOBILE_NAV_ALERTS)}`,
          route: '/home',
          title: 'Watch your Alerts bell',
          body: 'Landlord replies, viewing updates, and payment confirmations arrive here.',
          placement: 'bottom',
        },
        {
          id: 'tenant-pass-book',
          target: `${tourSel(TOUR_ANCHORS.NAV_ACCOUNT)}, ${tourSel(TOUR_ANCHORS.MOBILE_NAV_PROFILE)}`,
          route: '/home',
          title: 'Unlock contacts & booking',
          body: `Pay ${tFee} via Paystack Mobile Money or card for ${subDays} days of landlord contacts, GPS pins, and bookings.`,
          placement: 'bottom',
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
          target: `${tourSel(TOUR_ANCHORS.NAV_MY_PROPERTIES)}, ${tourSel(TOUR_ANCHORS.MOBILE_NAV_SAVED)}`,
          route: '/landlord/properties',
          title: 'Manage your listings here',
          body: 'View draft, pending, published, and rented properties from one clear table.',
          placement: 'bottom',
        },
        {
          id: 'landlord-add-cta',
          target: tourSel(TOUR_ANCHORS.LANDLORD_ADD),
          route: '/landlord/properties',
          title: 'Add a property step by step',
          body: `Upload photos, pin the house on the map, and settle the ${lFee} fee for ${listDays} days live.`,
          placement: 'bottom',
        },
        {
          id: 'landlord-alerts',
          target: `${tourSel(TOUR_ANCHORS.NAV_NOTIFICATIONS)}, ${tourSel(TOUR_ANCHORS.MOBILE_NAV_ALERTS)}`,
          route: '/landlord/properties',
          title: 'Catch tenant viewing alerts',
          body: 'Get notified right away when tenants request a viewing or send an inquiry.',
          placement: 'bottom',
        },
        {
          id: 'landlord-id-verify',
          target: tourSel(TOUR_ANCHORS.SETTINGS_ID_VERIFY),
          route: '/settings',
          title: 'Build trust with ID review',
          body: 'Upload your private ID here. The Verified badge appears only after an administrator reviews it.',
          placement: 'top',
        },
        {
          id: 'landlord-ai',
          target: `${tourSel(TOUR_ANCHORS.NAV_AI_CHAT)}, ${tourSel(TOUR_ANCHORS.MOBILE_NAV_AI_CHAT)}`,
          route: '/home',
          title: 'Twi & voice assistance',
          body: 'Use AI Chat or voice dictation to draft listings and translate tenant messages.',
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
          title: 'Monitor platform health',
          body: 'Track users, active access passes, pending listings, and Paystack revenue live.',
          placement: 'bottom',
        },
        {
          id: 'admin-approvals',
          target: tourSel(TOUR_ANCHORS.ADMIN_NAV_APPROVALS),
          route: '/admin',
          title: 'Approve paid listings',
          body: 'Review photos and details before listings go live for tenants.',
          placement: 'right',
        },
        {
          id: 'admin-reports',
          target: tourSel(TOUR_ANCHORS.ADMIN_NAV_REPORTS),
          route: '/admin',
          title: 'Handle flagged listings',
          body: 'Inspect tenant safety reports and suspend suspicious accounts or properties.',
          placement: 'right',
        },
        {
          id: 'admin-settings',
          target: tourSel(TOUR_ANCHORS.ADMIN_NAV_SETTINGS),
          route: '/admin',
          title: 'Configure live fees',
          body: `Currently set to ${tFee} tenant pass (${subDays} days) and ${lFee} listing (${listDays} days).`,
          placement: 'right',
        },
        {
          id: 'admin-tour-analytics',
          target: tourSel(TOUR_ANCHORS.ADMIN_TOUR_ANALYTICS),
          route: '/admin',
          title: 'Measure onboarding completion',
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
          title: 'One-tap quick filters',
          body: 'Filter by Verified badge, under GH₵2,000, beds, or furnished status in one click.',
          placement: 'bottom',
        },
        {
          id: 'exp-region',
          target: tourSel(TOUR_ANCHORS.EXPLORE_REGION),
          route: '/explore',
          title: 'Switch Ghana regions anytime',
          body: 'Jump between your chosen region and all 16 regions across Ghana.',
          placement: 'bottom',
        },
        {
          id: 'exp-filters',
          target: tourSel(TOUR_ANCHORS.EXPLORE_FILTERS),
          route: '/explore',
          title: 'Landmarks & voice search',
          body: 'Open Filters for water, parking, security, and distance from Ghana landmarks.',
          placement: 'bottom',
        },
        {
          id: 'exp-map',
          target: tourSel(TOUR_ANCHORS.EXPLORE_MAP_BTN),
          route: '/explore',
          title: 'Switch to Map view',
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
          title: 'Seven simple steps',
          body: 'Move smoothly through basics, location, details, photos, rent, payment, and review.',
          placement: 'bottom',
        },
        {
          id: 'wiz-voice',
          target: tourSel(TOUR_ANCHORS.WIZARD_VOICE_BAR),
          route: '/landlord/properties/new',
          title: 'Speak to auto-fill details',
          body: 'Describe your property in English or Twi and review the auto-filled fields.',
          placement: 'bottom',
        },
      ],
    },
  }
}

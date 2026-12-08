export const TOUR_ANCHORS = {
  // Primary Navigation & Shell
  NAV_HOME: 'nav-home',
  NAV_EXPLORE: 'nav-explore',
  NAV_MY_PROPERTIES: 'nav-my-properties',
  NAV_SAVED: 'nav-saved',
  NAV_PAYMENTS: 'nav-payments',
  NAV_AI_CHAT: 'nav-ai-chat',
  NAV_NOTIFICATIONS: 'nav-notifications',
  NAV_ACCOUNT: 'nav-account',
  TOUR_LAUNCHER: 'tour-launcher',

  // Mobile bottom navigation
  MOBILE_NAV_HOME: 'mobile-nav-home',
  MOBILE_NAV_SAVED: 'mobile-nav-saved',
  MOBILE_NAV_AI_CHAT: 'mobile-nav-ai-chat',
  MOBILE_NAV_ALERTS: 'mobile-nav-alerts',
  MOBILE_NAV_PROFILE: 'mobile-nav-profile',

  // Home & Explore
  HOME_HERO_MAP: 'home-hero-map',
  HOME_GUIDE_STRIP: 'home-guide-strip',
  EXPLORE_PILLS: 'explore-pills',
  EXPLORE_REGION: 'explore-region',
  EXPLORE_SEARCH: 'explore-search',
  EXPLORE_FILTERS: 'explore-filters',
  EXPLORE_MAP_BTN: 'explore-map-btn',
  EXPLORE_RESULTS: 'explore-results',
  PROPERTY_CARD: 'property-card',

  // Destination Page Workspaces (so the tour opens and shows each actual page)
  SAVED_PAGE_MAIN: 'saved-page-main',
  AI_CHAT_MAIN: 'ai-chat-main',
  NOTIFICATIONS_MAIN: 'notifications-main',

  // Settings & Profile
  SETTINGS_PROFILE_FORM: 'settings-profile-form',
  SETTINGS_ACCESS_CARD: 'settings-access-card',
  SETTINGS_ID_VERIFY: 'settings-id-verify',

  // Landlord
  LANDLORD_ADD: 'landlord-add',
  LANDLORD_TABLE: 'landlord-table',
  LANDLORD_INQUIRIES_MAIN: 'landlord-inquiries-main',
  WIZARD_VOICE_BAR: 'wizard-voice-bar',
  WIZARD_STEPS: 'wizard-steps',
  WIZARD_STEP_PAYMENT: 'wizard-step-payment',

  // Admin
  ADMIN_NAV_OVERVIEW: 'admin-nav-overview',
  ADMIN_NAV_APPROVALS: 'admin-nav-approvals',
  ADMIN_NAV_REPORTS: 'admin-nav-reports',
  ADMIN_NAV_USERS: 'admin-nav-users',
  ADMIN_NAV_SETTINGS: 'admin-nav-settings',
  ADMIN_KPIS: 'admin-kpis',
  ADMIN_TOUR_ANALYTICS: 'admin-tour-analytics',
} as const

export type TourAnchorId = (typeof TOUR_ANCHORS)[keyof typeof TOUR_ANCHORS]

export function tourSel(anchor: TourAnchorId | string): string {
  return `[data-tour="${anchor}"]`
}

import { Helmet } from 'react-helmet-async'
import { useLocation } from 'react-router-dom'

interface RouteMeta {
  title: string
  description: string
  noIndex?: boolean
}

const SITE_NAME = 'Fie'
const DEFAULT_DESC =
  'Fie – find and list reviewed rental homes across Ghana. Transparent GH₵ pricing and secure Paystack payments.'

const EXACT_ROUTES: Record<string, RouteMeta> = {
  '/': {
    title: 'Welcome to Fie – Rental Homes in Ghana',
    description:
      'Sign in or create an account to discover reviewed rental homes, apartments, and family compounds across Ghana.',
  },
  '/login': {
    title: 'Sign In | Fie',
    description: 'Log in to your Fie tenant, landlord, or administrator account.',
    noIndex: true,
  },
  '/signup': {
    title: 'Create an Account | Fie',
    description: 'Create a Fie tenant or landlord account to search or list rental properties in Ghana.',
    noIndex: true,
  },
  '/forgot-password': {
    title: 'Forgot Password | Fie',
    description: 'Reset your Fie account password securely.',
    noIndex: true,
  },
  '/reset-password': {
    title: 'Reset Password | Fie',
    description: 'Choose a new password for your Fie account.',
    noIndex: true,
  },
  '/auth/callback': {
    title: 'Signing In… | Fie',
    description: 'Completing authentication for your Fie account.',
    noIndex: true,
  },
  '/payment/callback': {
    title: 'Confirming Payment… | Fie',
    description: 'Verifying your Paystack payment with Fie.',
    noIndex: true,
  },
  '/home': {
    title: 'Home – Fie Rental Marketplace',
    description: DEFAULT_DESC,
  },
  '/explore': {
    title: 'Explore Rental Properties | Fie',
    description: 'Filter apartments, single rooms, chamber and halls, and houses across all 16 regions of Ghana.',
  },
  '/how-it-works': {
    title: 'How Fie Works | Fie',
    description: 'Learn how Fie connects tenants and landlords in Ghana with transparent flat fees.',
  },
  '/about': {
    title: 'About Fie | Ghana Rental Marketplace',
    description: 'Fie (“home” in Twi) connects people looking for rental homes with trusted property owners across Ghana.',
  },
  '/help': {
    title: 'Help Centre | Fie',
    description: 'Answers about payments, listings, verification, and account support on Fie.',
  },
  '/faq': {
    title: 'Frequently Asked Questions | Fie',
    description: 'Quick answers about fees, Paystack payments, listing reviews, and tenant access.',
  },
  '/privacy': {
    title: 'Privacy Policy | Fie',
    description: 'How Fie collects, uses, and protects your account and rental data.',
  },
  '/terms': {
    title: 'Terms and Conditions | Fie',
    description: 'Platform terms, flat fees, and listing guidelines for Fie users in Ghana.',
  },
  '/contact': {
    title: 'Contact Support | Fie',
    description: 'Reach the Fie team with questions about listings, payments, or your account.',
  },
}

const PREFIX_ROUTES: [string, RouteMeta][] = [
  [
    '/properties/',
    {
      title: 'Property Details | Fie',
      description: 'View photos, monthly rent in GH₵, location, and verified landlord information on Fie.',
    },
  ],
  [
    '/tenant/find',
    {
      title: 'Find a House – Tenant Portal | Fie',
      description: 'Search and filter verified rental listings with your tenant access.',
      noIndex: true,
    },
  ],
  [
    '/tenant/saved',
    {
      title: 'Saved Properties – Tenant Portal | Fie',
      description: 'Review the rental homes you have saved on Fie.',
      noIndex: true,
    },
  ],
  [
    '/tenant/subscription',
    {
      title: 'Search Access & Payment – Tenant Portal | Fie',
      description: 'Manage your 30-day tenant search access on Fie.',
      noIndex: true,
    },
  ],
  [
    '/tenant',
    {
      title: 'Tenant Dashboard | Fie',
      description: 'Manage your search access, saved listings, and landlord messages.',
      noIndex: true,
    },
  ],
  [
    '/landlord/properties/new',
    {
      title: 'Add Property – Landlord Portal | Fie',
      description: 'Submit a new rental listing for review on Fie.',
      noIndex: true,
    },
  ],
  [
    '/landlord/properties',
    {
      title: 'My Properties – Landlord Portal | Fie',
      description: 'Manage your rental listings, status, and renewals on Fie.',
      noIndex: true,
    },
  ],
  [
    '/landlord',
    {
      title: 'Landlord Dashboard | Fie',
      description: 'Manage your property listings, enquiries, and analytics on Fie.',
      noIndex: true,
    },
  ],
  [
    '/admin',
    {
      title: 'Admin Console | Fie',
      description: 'Platform administration, approvals, and analytics for Fie.',
      noIndex: true,
    },
  ],
]

export function resolveRouteMeta(pathname: string): RouteMeta {
  if (EXACT_ROUTES[pathname]) return EXACT_ROUTES[pathname]
  const match = PREFIX_ROUTES.find(([prefix]) => pathname.startsWith(prefix))
  if (match) return match[1]
  return { title: `${SITE_NAME} – Rental Homes in Ghana`, description: DEFAULT_DESC }
}

export function PageMeta({
  title,
  description = DEFAULT_DESC,
  noIndex = false,
}: {
  title: string
  description?: string
  noIndex?: boolean
}) {
  const { pathname } = useLocation()
  const canonicalUrl = typeof window !== 'undefined' ? `${window.location.origin}${pathname}` : pathname
  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:url" content={canonicalUrl} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="robots" content={noIndex ? 'noindex, nofollow' : 'index, follow'} />
      <link rel="canonical" href={canonicalUrl} />
    </Helmet>
  )
}

export function MetadataManager() {
  const { pathname } = useLocation()
  const meta = resolveRouteMeta(pathname)
  return <PageMeta title={meta.title} description={meta.description} noIndex={meta.noIndex} />
}

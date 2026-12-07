import { Helmet } from 'react-helmet-async'
import { useLocation } from 'react-router-dom'

interface RouteMeta {
  title: string
  description: string
  noIndex?: boolean
}

const SITE_NAME = 'ForRent'
const DEFAULT_DESC =
  'ForRent – find and list reviewed rental homes across Ghana. Transparent GH₵ pricing and secure Paystack payments.'

const EXACT_ROUTES: Record<string, RouteMeta> = {
  '/': {
    title: 'Welcome to ForRent – Rental Homes in Ghana',
    description:
      'Sign in or create an account to discover reviewed rental homes, apartments, and family compounds across Ghana.',
  },
  '/login': {
    title: 'Sign In | ForRent',
    description: 'Log in to your ForRent tenant, landlord, or administrator account.',
    noIndex: true,
  },
  '/signup': {
    title: 'Create an Account | ForRent',
    description: 'Create a ForRent tenant or landlord account to search or list rental properties in Ghana.',
    noIndex: true,
  },
  '/forgot-password': {
    title: 'Forgot Password | ForRent',
    description: 'Reset your ForRent account password securely.',
    noIndex: true,
  },
  '/reset-password': {
    title: 'Reset Password | ForRent',
    description: 'Choose a new password for your ForRent account.',
    noIndex: true,
  },
  '/auth/callback': {
    title: 'Signing In… | ForRent',
    description: 'Completing authentication for your ForRent account.',
    noIndex: true,
  },
  '/pay': {
    title: 'Unlock Website Access | ForRent',
    description: 'Pay once via Paystack to unlock full access to ForRent rental listings and landlord contacts.',
    noIndex: true,
  },
  '/payment/callback': {
    title: 'Confirming Payment… | ForRent',
    description: 'Verifying your Paystack payment with ForRent.',
    noIndex: true,
  },
  '/notifications': {
    title: 'Notifications | ForRent',
    description: 'View rental enquiry alerts, listing reviews, and payment updates on ForRent.',
    noIndex: true,
  },
  '/payments': {
    title: 'Payment History | ForRent',
    description: 'Review your Paystack transaction history and access passes on ForRent.',
    noIndex: true,
  },
  '/settings': {
    title: 'Profile Settings | ForRent',
    description: 'Update your ForRent contact details, profile photo, and preferences.',
    noIndex: true,
  },
  '/home': {
    title: 'Home – ForRent Rental Marketplace',
    description: DEFAULT_DESC,
  },
  '/explore': {
    title: 'Explore Rental Properties | ForRent',
    description: 'Filter apartments, single rooms, chamber and halls, and houses across all 16 regions of Ghana.',
  },
  '/how-it-works': {
    title: 'How ForRent Works | ForRent',
    description: 'Learn how ForRent connects tenants and landlords in Ghana with transparent flat fees.',
  },
  '/about': {
    title: 'About ForRent | Ghana Rental Marketplace',
    description: 'ForRent connects people looking for rental homes with trusted property owners across Ghana.',
  },
  '/help': {
    title: 'Help Centre | ForRent',
    description: 'Answers about payments, listings, verification, and account support on ForRent.',
  },
  '/faq': {
    title: 'Frequently Asked Questions | ForRent',
    description: 'Quick answers about fees, Paystack payments, listing reviews, and tenant access.',
  },
  '/privacy': {
    title: 'Privacy Policy | ForRent',
    description: 'How ForRent collects, uses, and protects your account and rental data.',
  },
  '/terms': {
    title: 'Terms and Conditions | ForRent',
    description: 'Platform terms, flat fees, and listing guidelines for ForRent users in Ghana.',
  },
  '/contact': {
    title: 'Contact Support | ForRent',
    description: 'Reach the ForRent team with questions about listings, payments, or your account.',
  },
}

const PREFIX_ROUTES: [string, RouteMeta][] = [
  [
    '/properties/',
    {
      title: 'Property Details | ForRent',
      description: 'View photos, monthly rent in GH₵, location, and verified landlord information on ForRent.',
    },
  ],
  [
    '/saved',
    {
      title: 'Saved Properties | ForRent',
      description: 'Review and compare the rental homes you have saved on ForRent.',
      noIndex: true,
    },
  ],
  [
    '/tenant/saved',
    {
      title: 'Saved Properties | ForRent',
      description: 'Review the rental homes you have saved on ForRent.',
      noIndex: true,
    },
  ],
  [
    '/tenant',
    {
      title: 'Saved Properties | ForRent',
      description: 'Review the rental homes you have saved and your account tools on ForRent.',
      noIndex: true,
    },
  ],
  [
    '/landlord/properties/new',
    {
      title: 'Add Property | ForRent',
      description: 'Submit a new rental listing for review on ForRent.',
      noIndex: true,
    },
  ],
  [
    '/landlord/properties',
    {
      title: 'My Properties | ForRent',
      description: 'Manage your rental listings, status, and renewals on ForRent.',
      noIndex: true,
    },
  ],
  [
    '/landlord',
    {
      title: 'Landlord Tools | ForRent',
      description: 'Manage your property listings, enquiries, and analytics on ForRent.',
      noIndex: true,
    },
  ],
  [
    '/admin',
    {
      title: 'Admin Console | ForRent',
      description: 'Platform administration, approvals, and analytics for ForRent.',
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

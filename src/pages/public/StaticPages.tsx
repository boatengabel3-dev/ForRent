import { Link } from 'react-router-dom'
import { ghs } from '../../lib/format'
import { useSettings, useSiteContent } from '../../lib/hooks'
import { LANDLORD_FEE_FALLBACK, TENANT_FEE_FALLBACK } from '../../lib/constants'
import { TranslatePanel } from '../../components/TranslatePanel'
import { TourLauncher } from '../../features/tour/TourLauncher'

const FAQ_DEFAULT = [
  { q: 'How much does it cost to search for a house?', a: 'Tenants pay a flat GH₵100 for 30 days of full search access, including exact locations and landlord contact details. The current fee is always shown before you pay.' },
  { q: 'How much does it cost to list a property?', a: 'Landlords pay GH₵200 per property listing. Each new property is paid separately. Listings run for 30 days unless renewed.' },
  { q: 'How do I pay?', a: 'Payments are processed by Paystack with MTN Mobile Money, Telecel Cash, AirtelTigo Money (where Paystack supports it), Visa or Mastercard.' },
  { q: 'I paid but my access is not active. What now?', a: 'Activation happens as soon as Paystack confirms the payment to our server, usually within a minute. Open Payment History, and if the payment still shows pending after 15 minutes, contact support with your payment reference.' },
  { q: 'Who approves listings?', a: 'Every listing is reviewed by a ForRent administrator before it becomes public.' },
  { q: 'What does “Verified landlord” mean?', a: 'It means an administrator has reviewed that landlord’s identification document. Listings without the badge have not been through that check, so stay careful and never pay rent before you have seen a property.' },
  { q: 'How do I report a suspicious listing?', a: 'Open the listing and use the “Report listing” button. Administrators see reports straight away.' },
]

export default function StaticPages({ page }: { page: string }) {
  const s = useSettings(); const faq = useSiteContent<{ q: string; a: string }[]>('faq', FAQ_DEFAULT)
  const about = useSiteContent<{ body: string }>('about', { body: 'ForRent is a rental marketplace for Ghana. We help people find a place to live and help property owners reach the people looking for one, with transparent flat fees and secure payments.' })
  const tFee = ghs(Number(s.data?.tenant_fee_pesewas ?? TENANT_FEE_FALLBACK)), lFee = ghs(Number(s.data?.landlord_fee_pesewas ?? LANDLORD_FEE_FALLBACK))
  const support = String(s.data?.support_email ?? 'support@example.com')

  const wrap = (title: string, intro: string, body: React.ReactNode) => (
    <><div className="static-hero-oval"><div className="container section" style={{ paddingBottom: '2.25rem' }}><h1 style={{ fontSize: 'clamp(2rem,4.5vw,3rem)' }}>{title}</h1><p className="muted" style={{ maxWidth: '60ch' }}>{intro}</p></div></div>
      <div className="container section" style={{ maxWidth: 860 }}>{body}</div></>
  )

  if (page === 'how') return wrap('How ForRent works', 'Two simple flat fees. No commissions.', (
    <div className="stack">
      <div className="grid g2">
        <div className="card"><h3>Tenants</h3><ol><li>Create a tenant account and verify your email.</li><li>Pay {tFee} through Paystack to unlock search for 30 days.</li><li>Filter listings, save favourites, see exact locations and contact landlords.</li></ol><p className="small muted">You can preview a limited set of listings for free.</p><div className="row" style={{ flexWrap: 'wrap', gap: '.5rem' }}><Link className="btn btn-primary" to="/signup?role=tenant">Start as tenant</Link><Link className="btn btn-ghost" to="/guide">Open Visual User Guide</Link></div></div>
        <div className="card"><h3>Landlords</h3><ol><li>Create a landlord account and complete your profile.</li><li>Add your property with photos, then pay {lFee} through Paystack.</li><li>An administrator reviews it. Once approved it goes live for 30 days.</li></ol><p className="small muted">Each property is a separate listing fee.</p><Link className="btn btn-gold" to="/signup?role=landlord">Start as landlord</Link></div>
      </div>
      <TranslatePanel
        title="Speak Your Language — Translate Rental Instructions"
        contextLabel="ForRent Ghana platform instructions and fees"
        originalText={`Tenants pay a flat ${tFee} through Paystack for 30 days of search access, saved favourites, exact locations, and landlord contacts. Landlords pay ${lFee} per listing through Paystack; each listing goes live for 30 days after administrator review. Never pay rent or deposit before viewing the property in person.`}
      />
    </div>))
  if (page === 'about') return wrap('About ForRent', 'Built for how Ghanaians actually look for homes.', (
    <div className="stack"><p style={{ whiteSpace: 'pre-line' }}>{about.body}</p>
      <p>We start with Ghana and cedi pricing, and the platform is built so other African markets can be added later.</p></div>))
  if (page === 'faq') return wrap('Frequently asked questions', 'Quick answers about fees, listings and safety.', (
    <div className="stack">{faq.map((f) => <details key={f.q} className="card flat"><summary style={{ fontWeight: 700, cursor: 'pointer' }}>{f.q}</summary><p style={{ margin: '.8rem 0 0' }}>{f.a}</p></details>)}</div>))
  if (page === 'help') return wrap('Help centre', 'Find the right answer or get in touch.', (
    <div className="stack">
      <div className="grid g2">
        {[['Payments', 'See your payment status and references under Payment History. Paid but not active? Wait a minute and refresh, then contact us with your reference.'], ['Listings', 'New listings are reviewed by an administrator. You will get a notification when yours is approved or needs changes.'], ['Staying safe', 'Never send money before viewing a property in person. Report anything suspicious from the listing page.'], ['Your account', 'Use “Forgot password” on the login page to reset your password.']].map(([t, d]) => <div className="card flat" key={t}><h3>{t}</h3><p style={{ margin: 0 }}>{d}</p></div>)}
        <div className="card flat stack" style={{ gap: '.65rem' }}>
          <h3 style={{ margin: 0 }}>Still stuck?</h3>
          <p style={{ margin: 0 }}>
            Open our simple step-by-step <Link to="/guide">User &amp; Booking Guide</Link>, email{' '}
            <a href={`mailto:${support}`}>{support}</a>, or use the <Link to="/contact">contact form</Link>.
          </p>
          <div className="row" style={{ gap: '.6rem', flexWrap: 'wrap' }}>
            <TourLauncher variant="button" label="Replay Interactive Tour" />
            <Link to="/faq" className="btn btn-ghost btn-sm">Read the FAQ</Link>
          </div>
        </div>
      </div>
      <TranslatePanel
        title="Speak Your Language — Translate Safety & Help Guide"
        contextLabel="tenant and landlord safety guidance"
        originalText="See your payment status in Payment History. New listings are reviewed by an administrator before going live. Staying safe: Never send Mobile Money or rent advance before viewing a property in person, and never share your MoMo PIN. Report anything suspicious from the listing page."
      />
    </div>))
  const draft = 'This is a starting template. Have it reviewed by a qualified Ghanaian lawyer before launch, and complete the company details.'
  if (page === 'privacy') return wrap('Privacy policy', draft, (
    <div className="stack"><h3>What we collect</h3><p>Account details (name, email, phone), profile preferences, property listings and photos, messages between tenants and landlords, and payment records (reference, amount, status). We never see or store your card or mobile money PIN: payments are handled by Paystack.</p>
      <h3>How we use it</h3><p>To run your account, show listings, process payments, send notifications, prevent fraud and keep the platform safe.</p>
      <h3>Who sees it</h3><p>Landlord phone and email are shown only to tenants with active paid search access. Identification documents are private and visible only to you and ForRent administrators.</p>
      <h3>Your rights</h3><p>You can ask to access, correct or delete your data under Ghana’s Data Protection Act, 2012 (Act 843). Contact {support}.</p></div>))
  return wrap('Terms and conditions', draft, (
    <div className="stack"><h3>Fees</h3><p>Tenants pay {tFee} for 30 days of search access. Landlords pay {lFee} per property listing, valid for 30 days after approval. Fees are set by ForRent and shown before payment.</p>
      <h3>Listings</h3><p>Landlords must provide accurate information and have the right to let the property. ForRent may reject, remove or suspend listings and accounts that break these terms.</p>
      <h3>No guarantee</h3><p>ForRent connects tenants and landlords. We do not own, inspect or manage properties, and rental agreements are between tenant and landlord. Never pay rent before viewing a property.</p>
      <h3>Refunds</h3><p>Fees are for access to a service already delivered. Refunds are handled case by case, for example for duplicate or failed payments. Contact {support}.</p></div>))
}

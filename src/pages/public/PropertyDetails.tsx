import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Bath,
  BedDouble,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  Home,
  Lock,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { errMsg, useEntitled, useSavedIds } from '../../lib/hooks'
import { Badge, Empty, Modal, PropertyDetailSkeleton, Skeleton } from '../../components/Common'
import { FlyIn } from '../../components/Motion3D'
import { PageMeta } from '../../components/MetadataManager'
import { TranslatePanel } from '../../components/TranslatePanel'
import { AudioTranscribeControl } from '../../components/AudioTranscribeControl'
import {
  cleanUtilitiesNote,
  extractRentPeriod,
  fmtDate,
  ghs,
  ghsCode,
  rentPeriodUnit,
} from '../../lib/format'
import { typeLabel } from '../../lib/constants'
import { findShowcaseProperty } from '../../lib/media'
import { useToast } from '../../lib/toast'

const PropertyDetailMap = lazy(() =>
  import('../../components/PropertyMap').then((m) => ({ default: m.PropertyDetailMap })),
)
const ViewingBookingSheet = lazy(() =>
  import('../../components/ViewingBookingSheet').then((m) => ({ default: m.ViewingBookingSheet })),
)

export default function PropertyDetails() {
  const { id } = useParams()
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const { profile } = useAuth()
  const { entitled } = useEntitled()
  const toast = useToast()
  const { ids, toggle } = useSavedIds()
  const [i, setI] = useState(0)
  const [contactOpen, setContactOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [bookingOpen, setBookingOpen] = useState(false)

  const showcase = findShowcaseProperty(id)
  const q = useQuery({
    queryKey: ['property', id, profile?.id, entitled],
    enabled: isConfigured && Boolean(id) && !showcase,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_property_detail', { p_id: id })
      if (error) throw error
      return (data ?? null) as any
    },
  })

  useEffect(() => {
    if (isConfigured && id && !showcase) {
      supabase.rpc('record_property_view', { p_id: id }).then(() => {})
    }
  }, [id, showcase])

  const p = showcase ? { ...showcase, entitled } : q.data
  const isOwner = Boolean(p && profile?.id && profile.id === p.landlord_id)
  const canAccessProtected = Boolean(
    p && (profile?.role === 'admin' || isOwner || entitled || (isConfigured && p.entitled)),
  )

  useEffect(() => {
    const intent = sp.get('intent')
    if (!p || !intent || !canAccessProtected) return
    if (intent === 'book') setBookingOpen(true)
    else if (intent === 'contact') setContactOpen(true)
    else if (intent === 'location') {
      document.getElementById('property-location')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    const next = new URLSearchParams(sp)
    next.delete('intent')
    setSp(next, { replace: true })
  }, [p?.id, canAccessProtected, sp, setSp])

  if (!showcase && q.isLoading) return <PropertyDetailSkeleton />
  if (!p) {
    return (
      <div className="container section">
        <Empty title="This property is not available">
          <p>It may have been rented, removed or expired.</p>
          <Link className="btn btn-primary" to="/explore">
            Browse properties
          </Link>
        </Empty>
      </div>
    )
  }

  const imgs: { id: string; image_url: string }[] = p.images ?? []
  const saved = ids.includes(p.id)
  const period = extractRentPeriod(p)
  const periodUnit = rentPeriodUnit(period)
  const utilitiesText = cleanUtilitiesNote(p.utilities_note)
  const fullLocation = [p.neighbourhood, p.district, p.city, p.region].filter(Boolean).join(', ')
  const translatableBundle = [
    `Title: ${p.title}`,
    `Location: ${fullLocation}`,
    `Rent: ${ghsCode(p.monthly_rent)} / ${periodUnit} · Advance: ${p.advance_months} months · Agency fee: ${p.agency_fee ? ghsCode(p.agency_fee) : 'None'}`,
    utilitiesText ? `Utilities: ${utilitiesText}` : '',
    `Description: ${p.description}`,
  ]
    .filter(Boolean)
    .join('\n\n')

  const goPayForAction = (intent: 'book' | 'contact' | 'location') => {
    nav(`/pay?property=${encodeURIComponent(p.id)}&intent=${intent}`, {
      state: {
        from: `/properties/${p.id}?intent=${intent}`,
        intent,
        property: {
          id: p.id,
          title: p.title,
          property_type: p.property_type,
          region: p.region,
          city: p.city,
          neighbourhood: p.neighbourhood,
          monthly_rent: p.monthly_rent,
          rent_period: period,
          advance_months: p.advance_months,
          agency_fee: p.agency_fee,
          utilities_note: p.utilities_note,
          bedrooms: p.bedrooms,
          bathrooms: p.bathrooms,
          furnished: p.furnished,
          availability_status: p.availability_status,
          landlord_verified: Boolean(p.landlord?.verified ?? p.landlord_verified),
          cover_url: imgs[0]?.image_url ?? p.cover_url ?? null,
        },
      },
    })
  }

  return (
    <div className="container section">
      <PageMeta
        title={`${p.title} – ${p.city} | ForRent`}
        description={`${typeLabel(p.property_type)} in ${fullLocation} for ${ghs(p.monthly_rent)} / ${periodUnit} on ForRent.`}
      />
      <div className="detail-layout">
        <FlyIn immediate direction="up" className="stack">
          <div className="gallery">
            <div className="gallery-main">
              {imgs.length ? (
                <img src={imgs[i]?.image_url} alt={`${p.title}, photo ${i + 1} of ${imgs.length}`} />
              ) : (
                <div className="prop-fallback">
                  <Home size={56} />
                </div>
              )}
              {imgs.length > 1 && (
                <>
                  <button
                    type="button"
                    className="icon-btn gallery-nav"
                    style={{ left: 10 }}
                    onClick={() => setI((i - 1 + imgs.length) % imgs.length)}
                    aria-label="Previous photo"
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    type="button"
                    className="icon-btn gallery-nav"
                    style={{ right: 10 }}
                    onClick={() => setI((i + 1) % imgs.length)}
                    aria-label="Next photo"
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
            {imgs.length > 1 && (
              <div className="thumbs">
                {imgs.map((m, n) => (
                  <button
                    type="button"
                    key={m.id}
                    className={n === i ? 'on' : ''}
                    onClick={() => setI(n)}
                    aria-label={`Show photo ${n + 1}`}
                  >
                    <img src={m.image_url} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="row">
              {p.landlord?.verified && (
                <Badge tone="ok">
                  <ShieldCheck size={12} />
                  Verified landlord
                </Badge>
              )}
              <Badge tone="gold">{typeLabel(p.property_type)}</Badge>
              <Badge tone={p.availability_status === 'available' ? 'ok' : 'warn'}>
                {p.availability_status}
              </Badge>
              {p.is_seed && <Badge>Sample listing</Badge>}
            </div>
            <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.6rem)', marginTop: '.6rem' }}>{p.title}</h1>
            <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <p className="muted row" style={{ gap: '.3rem', margin: 0 }}>
                <MapPin size={16} />
                {canAccessProtected && p.address ? `${p.address}, ` : ''}
                {fullLocation}
              </p>
              {!canAccessProtected && !isOwner && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => goPayForAction('location')}
                >
                  <Lock size={13} /> Unlock exact location
                </button>
              )}
            </div>
          </div>

          <div className="facts">
            <div className="fact">
              <b>Bedrooms</b>
              <BedDouble size={14} /> {p.bedrooms}
            </div>
            <div className="fact">
              <b>Bathrooms</b>
              <Bath size={14} /> {p.bathrooms}
            </div>
            <div className="fact">
              <b>Toilets</b>
              {p.toilets}
            </div>
            <div className="fact">
              <b>Kitchen</b>
              {p.kitchen}
            </div>
            <div className="fact">
              <b>Furnishing</b>
              {String(p.furnished).replace('_', '-')}
            </div>
            <div className="fact">
              <b>Listed</b>
              {fmtDate(p.published_at)}
            </div>
            <div className="fact">
              <b>Available from</b>
              {fmtDate(p.available_from) === '–' ? 'Now' : fmtDate(p.available_from)}
            </div>
          </div>

          <div className="chips">
            {[
              p.water && 'Water',
              p.electricity && 'Electricity',
              p.security && 'Security',
              p.parking && 'Parking',
              ...(p.facilities ?? []),
            ]
              .filter(Boolean)
              .map((f: string) => (
                <span className="chip" key={f}>
                  {f}
                </span>
              ))}
          </div>

          <div>
            <h3>About this property</h3>
            <p style={{ whiteSpace: 'pre-line' }}>{p.description}</p>
          </div>

          <TranslatePanel
            originalText={translatableBundle}
            contextLabel="property listing description and financial terms"
            title="Speak Your Language — Translate Property Details"
            preservedSummary={`${ghsCode(p.monthly_rent)} / ${periodUnit}, ${p.bedrooms} bedrooms, ${p.advance_months} mo. advance`}
          />

          <div id="property-location">
            <Suspense fallback={<Skeleton height={300} />}>
              <PropertyDetailMap
                p={{ ...p, entitled: canAccessProtected }}
                onUnlockLocation={() => goPayForAction('location')}
              />
            </Suspense>
          </div>

          <div className="card flat row">
            <div
              className="logo-mark"
              style={{ width: 48, height: 48, borderRadius: 14, color: '#D4A84F' }}
            >
              {p.landlord?.avatar_url ? (
                <img src={p.landlord.avatar_url} alt="" style={{ borderRadius: 14 }} />
              ) : (
                p.landlord?.name?.[0] ?? 'L'
              )}
            </div>
            <div>
              <strong>{p.landlord?.name || 'Landlord'}</strong>
              <div className="small muted">
                Member since {fmtDate(p.landlord?.member_since)} ·{' '}
                {p.landlord?.verified ? 'Identification reviewed by ForRent' : 'Not yet verified'}
              </div>
            </div>
          </div>
        </FlyIn>

        <FlyIn immediate direction="right" delay={0.08} className="sticky">
          <aside className="stack">
            <div className="card">
            <div className="prop-price" style={{ fontSize: '2rem' }}>
              {ghs(p.monthly_rent)} <small>/ {periodUnit}</small>
            </div>
            <div className="small muted">
              {ghsCode(p.monthly_rent)} per {periodUnit}
            </div>
            <div className="stack small" style={{ margin: '1rem 0' }}>
              <div className="row between">
                <span className="muted">Advance payment</span>
                <b>
                  {p.advance_months} {p.advance_months === 1 ? 'month' : 'months'}
                </b>
              </div>
              <div className="row between">
                <span className="muted">Agency fee</span>
                <b>{p.agency_fee ? ghs(p.agency_fee) : 'None'}</b>
              </div>
              {utilitiesText && (
                <div>
                  <span className="muted">Utilities: </span>
                  {utilitiesText}
                </div>
              )}
            </div>

            {isOwner ? (
              <Link className="btn btn-primary btn-block" to={`/landlord/properties/${p.id}/edit`}>
                Edit your listing
              </Link>
            ) : (
              <div className="stack" style={{ gap: '.55rem' }}>
                <button
                  type="button"
                  className="btn btn-gold btn-block"
                  data-tour="property-book-cta"
                  onClick={() => (canAccessProtected ? setBookingOpen(true) : goPayForAction('book'))}
                >
                  <Calendar size={16} />
                  Book Viewing
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  data-tour="property-contact-cta"
                  onClick={() => (canAccessProtected ? setContactOpen(true) : goPayForAction('contact'))}
                >
                  {!canAccessProtected && <Lock size={15} />}
                  Contact landlord
                </button>
                {!canAccessProtected && (
                  <p className="small muted" style={{ margin: '.15rem 0 0', lineHeight: 1.45 }}>
                    Browsing is free. You only pay the Access Pass when you are ready to book a visit, see the exact house location, or message/call the landlord.
                  </p>
                )}
              </div>
            )}

            <div className="row" style={{ marginTop: '.8rem' }}>
              {profile && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    toggle.mutate(
                      {
                        id: p.id,
                        item: {
                          id: p.id,
                          title: p.title,
                          property_type: p.property_type,
                          region: p.region,
                          city: p.city,
                          neighbourhood: p.neighbourhood,
                          monthly_rent: p.monthly_rent,
                          rent_period: period,
                          utilities_note: p.utilities_note,
                          latitude: p.latitude,
                          longitude: p.longitude,
                          bedrooms: p.bedrooms,
                          bathrooms: p.bathrooms,
                          furnished: p.furnished,
                          availability_status: p.availability_status,
                          landlord_verified: Boolean(p.landlord?.verified ?? p.landlord_verified),
                          is_seed: p.is_seed,
                          cover_url: imgs[0]?.image_url ?? p.cover_url ?? null,
                        },
                      },
                      {
                        onSuccess: (added) => toast(added ? 'Property added to Saved.' : 'Removed from Saved.', 'ok'),
                        onError: () => toast('Could not update saved properties.', 'bad'),
                      },
                    )
                  }
                >
                  <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
                  {saved ? 'Saved' : 'Save'}
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  profile && !showcase
                    ? setReportOpen(true)
                    : toast('Thank you for flagging—our team can be reached on the Contact page.')
                }
              >
                <Flag size={16} />
                Report listing
              </button>
            </div>
          </div>

          <div className="safety-notice-card" role="note" aria-label="Ghana renting safety notice">
            <ShieldAlert size={18} />
            <div>
              <strong>Inspect before paying rent</strong>
              <p className="small muted" style={{ margin: '.2rem 0 0' }}>
                Never send Mobile Money (MoMo), bank transfers, or cash deposits before visiting the
                property in person and meeting the landlord or caretaker. ForRent never asks for
                your MoMo PIN.
              </p>
            </div>
          </div>
          </aside>
        </FlyIn>
      </div>

      {bookingOpen && (
        <Suspense fallback={null}>
          <ViewingBookingSheet
            property={{
              ...p,
              cover_url: imgs[0]?.image_url ?? p.cover_url ?? null,
              landlord_verified: Boolean(p.landlord?.verified ?? p.landlord_verified),
            }}
            open={bookingOpen}
            onClose={() => setBookingOpen(false)}
            initialStage="calendar"
            onContactOwner={() => setContactOpen(true)}
          />
        </Suspense>
      )}
      <ContactModal
        open={contactOpen}
        onClose={() => setContactOpen(false)}
        p={p}
        isShowcase={Boolean(showcase)}
      />
      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} propertyId={p.id} />
    </div>
  )
}

function ContactModal({
  open,
  onClose,
  p,
  isShowcase,
}: {
  open: boolean
  onClose: () => void
  p: any
  isShowcase: boolean
}) {
  const { profile } = useAuth()
  const toast = useToast()
  const [msg, setMsg] = useState(`Hello, I am interested in "${p.title}". Is it still available?`)
  const contact = useQuery({
    queryKey: ['contact', p.id],
    enabled: isConfigured && open && !isShowcase,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_landlord_contact', { p_id: p.id })
      if (error) throw error
      return (data ?? null) as { name: string; phone: string; email: string } | null
    },
  })
  const send = useMutation({
    mutationFn: async () => {
      if (isShowcase || !profile) return
      const { error } = await supabase
        .from('property_inquiries')
        .insert({ tenant_id: profile.id, property_id: p.id, message: msg })
      if (error) throw error
    },
    onSuccess: () => {
      toast('Message sent to the landlord.', 'ok')
      onClose()
    },
    onError: (e) => toast(errMsg(e), 'bad'),
  })
  const contactInfo = isShowcase ? p.landlord : contact.data
  const digits = (contactInfo?.phone ?? '').replace(/\D/g, '')
  return (
    <Modal open={open} onClose={onClose} title="Contact landlord">
      {!isShowcase && contact.isLoading ? (
        <div className="stack">
          <Skeleton width="60%" height={20} />
          <Skeleton width="100%" height={42} radius={12} />
          <Skeleton width="100%" height={90} radius={12} />
        </div>
      ) : contactInfo ? (
        <div className="stack">
          <div className="card flat">
            <b>{contactInfo.name}</b>
            <div className="row" style={{ marginTop: '.5rem' }}>
              {contactInfo.phone && (
                <>
                  <a className="btn btn-primary btn-sm" href={`tel:${contactInfo.phone}`}>
                    <Phone size={14} />
                    {contactInfo.phone}
                  </a>
                  <a
                    className="btn btn-ghost btn-sm"
                    href={`https://wa.me/${digits}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    WhatsApp
                  </a>
                </>
              )}
            </div>
            <div className="small muted" style={{ marginTop: '.5rem' }}>
              {contactInfo.email}
            </div>
          </div>
          <div className="field">
            <label htmlFor="msg">Send a message through ForRent</label>
            <textarea
              id="msg"
              className="input"
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              maxLength={1000}
            />
            <div style={{ marginTop: '.45rem' }}>
              <AudioTranscribeControl
                label="Dictate message"
                compact
                onTranscript={(txt) =>
                  setMsg((cur) => (cur.trim() ? `${cur.trim()} ${txt}` : txt).slice(0, 1000))
                }
              />
            </div>
          </div>
          <button
            type="button"
            className="btn btn-gold btn-block"
            disabled={send.isPending || msg.trim().length < 5}
            onClick={() => send.mutate()}
          >
            {send.isPending ? 'Sending…' : 'Send message'}
          </button>
        </div>
      ) : (
        <div className="alert bad">{errMsg(contact.error)}</div>
      )}
    </Modal>
  )
}

function ReportModal({
  open,
  onClose,
  propertyId,
}: {
  open: boolean
  onClose: () => void
  propertyId: string
}) {
  const { profile } = useAuth()
  const toast = useToast()
  const [reason, setReason] = useState('scam_or_fraud')
  const [desc, setDesc] = useState('')
  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('property_reports')
        .insert({ reporter_id: profile!.id, property_id: propertyId, reason, description: desc || null })
      if (error) throw error
    },
    onSuccess: () => {
      toast('Thank you. Our team will review this listing.', 'ok')
      onClose()
    },
    onError: (e: any) =>
      toast(e?.code === '23505' ? 'You have already reported this listing.' : errMsg(e), 'bad'),
  })
  return (
    <Modal open={open} onClose={onClose} title="Report this listing">
      <div className="field">
        <label htmlFor="rr">Reason</label>
        <select
          id="rr"
          className="input"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        >
          <option value="scam_or_fraud">Looks like a scam or fraud</option>
          <option value="wrong_information">Wrong information</option>
          <option value="already_rented">Already rented</option>
          <option value="inappropriate_content">Inappropriate content</option>
          <option value="duplicate">Duplicate listing</option>
          <option value="other">Something else</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="rd">Details (optional)</label>
        <textarea
          id="rd"
          className="input"
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          maxLength={1000}
        />
      </div>
      <button
        type="button"
        className="btn btn-primary btn-block"
        disabled={m.isPending}
        onClick={() => m.mutate()}
      >
        Submit report
      </button>
    </Modal>
  )
}

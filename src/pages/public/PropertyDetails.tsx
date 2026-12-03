import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { BedDouble, Bath, ChevronLeft, ChevronRight, Flag, Heart, Lock, MapPin, Phone, ShieldCheck, Home } from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { errMsg, useSavedIds, useSettings } from '../../lib/hooks'
import { Badge, Empty, Modal, PropertyDetailSkeleton, Skeleton } from '../../components/Common'
import { PageMeta } from '../../components/MetadataManager'
import { ghs, fmtDate } from '../../lib/format'
import { typeLabel } from '../../lib/constants'
import { findShowcaseProperty } from '../../lib/media'
import { useToast } from '../../lib/toast'

const MAPS_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined

function MapEmbed({ p }: { p: any }) {
  const has = p.latitude != null && p.longitude != null
  const q = has ? `${p.latitude},${p.longitude}` : [p.neighbourhood, p.city, 'Ghana'].filter(Boolean).join(', ')
  const zoom = p.entitled ? 15 : 13
  const src = MAPS_KEY ? `https://www.google.com/maps/embed/v1/place?key=${MAPS_KEY}&q=${encodeURIComponent(q)}&zoom=${zoom}`
    : `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=${zoom}&output=embed`
  return <iframe className="map-frame" title="Property location map" src={src} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
}

export default function PropertyDetails() {
  const { id } = useParams(); const { profile } = useAuth(); const toast = useToast(); const { ids, toggle } = useSavedIds()
  const [i, setI] = useState(0); const [contactOpen, setContactOpen] = useState(false); const [reportOpen, setReportOpen] = useState(false)
  const showcase = findShowcaseProperty(id)
  const q = useQuery({ queryKey: ['property', id, profile?.id], enabled: isConfigured && Boolean(id) && !showcase, queryFn: async () => { const { data, error } = await supabase.rpc('get_property_detail', { p_id: id }); if (error) throw error; return (data ?? null) as any } })
  useEffect(() => { if (isConfigured && id && !showcase) supabase.rpc('record_property_view', { p_id: id }).then(() => {}) }, [id, showcase])

  if (!showcase && q.isLoading) return <PropertyDetailSkeleton />
  const p = showcase ? { ...showcase, entitled: true } : q.data
  if (!p) return <div className="container section"><Empty title="This property is not available"><p>It may have been rented, removed or expired.</p><Link className="btn btn-primary" to="/explore">Browse properties</Link></Empty></div>
  const imgs: { id: string; image_url: string }[] = p.images ?? []
  const isTenant = profile?.role === 'tenant'; const isOwner = profile?.id && profile.id === p.landlord_id
  const saved = ids.includes(p.id)
  const canOpenContact = Boolean(showcase || p.entitled || !isConfigured)

  return (
    <div className="container section">
      <PageMeta
        title={`${p.title} – ${p.city} | ForRent`}
        description={`${typeLabel(p.property_type)} in ${[p.neighbourhood, p.city, p.region].filter(Boolean).join(', ')} for ${ghs(p.monthly_rent)} / month on ForRent.`}
      />
      <div className="detail-layout">
        <div className="stack">
          <div className="gallery">
            <div className="gallery-main">
              {imgs.length ? <img src={imgs[i]?.image_url} alt={`${p.title}, photo ${i + 1} of ${imgs.length}`} /> : <div className="prop-fallback adinkra"><Home size={56} /></div>}
              {imgs.length > 1 && <>
                <button className="icon-btn gallery-nav" style={{ left: 10 }} onClick={() => setI((i - 1 + imgs.length) % imgs.length)} aria-label="Previous photo"><ChevronLeft /></button>
                <button className="icon-btn gallery-nav" style={{ right: 10 }} onClick={() => setI((i + 1) % imgs.length)} aria-label="Next photo"><ChevronRight /></button></>}
            </div>
            {imgs.length > 1 && <div className="thumbs">{imgs.map((m, n) => <button key={m.id} className={n === i ? 'on' : ''} onClick={() => setI(n)} aria-label={`Show photo ${n + 1}`}><img src={m.image_url} alt="" loading="lazy" /></button>)}</div>}
          </div>

          <div>
            <div className="row">{p.landlord?.verified && <Badge tone="ok"><ShieldCheck size={12} />Verified landlord</Badge>}<Badge tone="gold">{typeLabel(p.property_type)}</Badge><Badge tone={p.availability_status === 'available' ? 'ok' : 'warn'}>{p.availability_status}</Badge>{p.is_seed && <Badge>Sample listing</Badge>}</div>
            <h1 style={{ fontSize: 'clamp(1.8rem,4vw,2.6rem)', marginTop: '.6rem' }}>{p.title}</h1>
            <p className="muted row" style={{ gap: '.3rem' }}><MapPin size={16} />{p.entitled && p.address ? `${p.address}, ` : ''}{[p.neighbourhood, p.district, p.city, p.region].filter(Boolean).join(', ')}</p>
          </div>

          <div className="facts">
            <div className="fact"><b>Bedrooms</b><BedDouble size={14} /> {p.bedrooms}</div><div className="fact"><b>Bathrooms</b><Bath size={14} /> {p.bathrooms}</div>
            <div className="fact"><b>Toilets</b>{p.toilets}</div><div className="fact"><b>Kitchen</b>{p.kitchen}</div>
            <div className="fact"><b>Furnishing</b>{String(p.furnished).replace('_', '-')}</div><div className="fact"><b>Listed</b>{fmtDate(p.published_at)}</div>
            <div className="fact"><b>Available from</b>{fmtDate(p.available_from) === '–' ? 'Now' : fmtDate(p.available_from)}</div>
          </div>
          <div className="chips">{[p.water && 'Water', p.electricity && 'Electricity', p.security && 'Security', p.parking && 'Parking', ...(p.facilities ?? [])].filter(Boolean).map((f: string) => <span className="chip" key={f}>{f}</span>)}</div>
          <div><h3>About this property</h3><p style={{ whiteSpace: 'pre-line' }}>{p.description}</p></div>

          <div>
            <h3>Location</h3>
            <MapEmbed p={p} />
          </div>
          <div className="card flat row"><div className="logo-mark" style={{ width: 48, height: 48, borderRadius: 14, color: '#D4A84F' }}>{p.landlord?.avatar_url ? <img src={p.landlord.avatar_url} alt="" style={{ borderRadius: 14 }} /> : (p.landlord?.name?.[0] ?? 'L')}</div>
            <div><strong>{p.landlord?.name || 'Landlord'}</strong><div className="small muted">Member since {fmtDate(p.landlord?.member_since)} · {p.landlord?.verified ? 'Identification reviewed by ForRent' : 'Not yet verified'}</div></div></div>
        </div>

        <aside className="sticky stack">
          <div className="card">
            <div className="prop-price" style={{ fontSize: '2rem' }}>{ghs(p.monthly_rent)} <small>/ month</small></div>
            <div className="stack small" style={{ margin: '1rem 0' }}>
              <div className="row between"><span className="muted">Advance payment</span><b>{p.advance_months} {p.advance_months === 1 ? 'month' : 'months'}</b></div>
              <div className="row between"><span className="muted">Agency fee</span><b>{p.agency_fee ? ghs(p.agency_fee) : 'None'}</b></div>
              {p.utilities_note && <div><span className="muted">Utilities: </span>{p.utilities_note}</div>}
            </div>
            {isOwner ? <Link className="btn btn-primary btn-block" to={`/landlord/properties/${p.id}/edit`}>Edit your listing</Link>
              : canOpenContact ? <button className="btn btn-gold btn-block" onClick={() => setContactOpen(true)}>Contact landlord</button>
              : <Link className="btn btn-gold btn-block" to="/contact">Enquire via ForRent support</Link>}
            <div className="row" style={{ marginTop: '.8rem' }}>
              {isTenant && <button className="btn btn-ghost btn-sm" onClick={() => toggle.mutate(p.id)}><Heart size={16} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save'}</button>}
              <button className="btn btn-ghost btn-sm" onClick={() => (profile && !showcase ? setReportOpen(true) : toast('Thank you for flagging—our team can be reached on the Contact page.'))}><Flag size={16} />Report listing</button>
            </div>
          </div>
        </aside>
      </div>
      <ContactModal open={contactOpen} onClose={() => setContactOpen(false)} p={p} isShowcase={Boolean(showcase)} />
      <ReportModal open={reportOpen} onClose={() => setReportOpen(false)} propertyId={p.id} />
    </div>
  )
}

function ContactModal({ open, onClose, p, isShowcase }: { open: boolean; onClose: () => void; p: any; isShowcase: boolean }) {
  const { profile } = useAuth(); const toast = useToast(); const [msg, setMsg] = useState(`Hello, I am interested in "${p.title}". Is it still available?`)
  const contact = useQuery({ queryKey: ['contact', p.id], enabled: isConfigured && open && !isShowcase, queryFn: async () => { const { data, error } = await supabase.rpc('get_landlord_contact', { p_id: p.id }); if (error) throw error; return (data ?? null) as { name: string; phone: string; email: string } | null } })
  const send = useMutation({
    mutationFn: async () => {
      if (isShowcase || !profile) return
      const { error } = await supabase.from('property_inquiries').insert({ tenant_id: profile.id, property_id: p.id, message: msg })
      if (error) throw error
    },
    onSuccess: () => { toast('Message sent to the landlord.', 'ok'); onClose() }, onError: (e) => toast(errMsg(e), 'bad'),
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
          <div className="card flat"><b>{contactInfo.name}</b>
            <div className="row" style={{ marginTop: '.5rem' }}>{contactInfo.phone && <><a className="btn btn-primary btn-sm" href={`tel:${contactInfo.phone}`}><Phone size={14} />{contactInfo.phone}</a><a className="btn btn-ghost btn-sm" href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer">WhatsApp</a></>}</div>
            <div className="small muted" style={{ marginTop: '.5rem' }}>{contactInfo.email}</div></div>
          <div className="field"><label htmlFor="msg">Send a message through ForRent</label><textarea id="msg" className="input" value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={1000} /></div>
          <button className="btn btn-gold btn-block" disabled={send.isPending || msg.trim().length < 5} onClick={() => send.mutate()}>{send.isPending ? 'Sending…' : 'Send message'}</button>
        </div>
      ) : <div className="alert bad">{errMsg(contact.error)}</div>}
    </Modal>
  )
}

function ReportModal({ open, onClose, propertyId }: { open: boolean; onClose: () => void; propertyId: string }) {
  const { profile } = useAuth(); const toast = useToast(); const [reason, setReason] = useState('scam_or_fraud'); const [desc, setDesc] = useState('')
  const m = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('property_reports').insert({ reporter_id: profile!.id, property_id: propertyId, reason, description: desc || null }); if (error) throw error },
    onSuccess: () => { toast('Thank you. Our team will review this listing.', 'ok'); onClose() },
    onError: (e: any) => toast(e?.code === '23505' ? 'You have already reported this listing.' : errMsg(e), 'bad'),
  })
  return (
    <Modal open={open} onClose={onClose} title="Report this listing">
      <div className="field"><label htmlFor="rr">Reason</label><select id="rr" className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
        <option value="scam_or_fraud">Looks like a scam or fraud</option><option value="wrong_information">Wrong information</option><option value="already_rented">Already rented</option><option value="inappropriate_content">Inappropriate content</option><option value="duplicate">Duplicate listing</option><option value="other">Something else</option></select></div>
      <div className="field"><label htmlFor="rd">Details (optional)</label><textarea id="rd" className="input" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={1000} /></div>
      <button className="btn btn-primary btn-block" disabled={m.isPending} onClick={() => m.mutate()}>Submit report</button>
    </Modal>
  )
}

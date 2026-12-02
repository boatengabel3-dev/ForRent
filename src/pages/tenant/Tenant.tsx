import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Heart, MessageSquare, CreditCard, Search } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useEntitled, useSettings } from '../../lib/hooks'
import { Badge, Empty, Kpi, PropertyCardSkeleton } from '../../components/Common'
import { PropertyCard, toCard } from '../../components/PropertyCard'
import { daysLeft, fmtDate, fmtDateTime, ghs } from '../../lib/format'
import { TENANT_FEE_FALLBACK } from '../../lib/constants'
import { startCheckout } from '../../lib/payments'
import { useToast } from '../../lib/toast'

export default function Tenant({ page }: { page: string }) {
  if (page === 'saved') return <Saved />
  if (page === 'subscription') return <Subscription />
  return <Dashboard />
}

function AccessCard() {
  const { entitled, subscription } = useEntitled(); const s = useSettings(); const fee = Number(s.data?.tenant_fee_pesewas ?? TENANT_FEE_FALLBACK)
  return entitled ? (
    <div className="card"><Badge tone="ok">Search access active</Badge><h3 style={{ marginTop: '.6rem' }}>{daysLeft(subscription?.expires_at)} days left</h3><p className="muted">Expires {fmtDate(subscription?.expires_at)}.</p><div className="row"><Link className="btn btn-primary" to="/tenant/find">Find a house</Link><Link className="btn btn-ghost" to="/tenant/subscription">Renew</Link></div></div>
  ) : (
    <div className="card gate"><h3>Unlock house search</h3><p className="muted">Pay {ghs(fee)} once for 30 days of full search, exact locations and landlord contacts.</p><Link className="btn btn-gold" to="/tenant/subscription">Unlock for {ghs(fee)}</Link></div>
  )
}

function Dashboard() {
  const { profile } = useAuth()
  const c = useQuery({ queryKey: ['tenant-counts', profile?.id], queryFn: async () => ({
    saved: (await supabase.from('saved_properties').select('id', { count: 'exact', head: true })).count ?? 0,
    inq: (await supabase.from('property_inquiries').select('id', { count: 'exact', head: true })).count ?? 0 }) })
  const inq = useQuery({ queryKey: ['my-inquiries'], queryFn: async () => (await supabase.from('property_inquiries').select('id,message,status,landlord_reply,replied_at,created_at,property_id').order('created_at', { ascending: false }).limit(8)).data ?? [] })
  return (
    <>
      <div><h2 style={{ margin: 0 }}>Hello, {profile?.full_name?.split(' ')[0]}</h2><p className="muted">Here is where things stand.</p></div>
      <div className="grid g2"><AccessCard />
        <div className="kpis" style={{ gridTemplateColumns: '1fr 1fr' }}><Kpi label="Saved" value={c.data?.saved ?? '–'} icon={<Heart size={14} />} /><Kpi label="Messages sent" value={c.data?.inq ?? '–'} icon={<MessageSquare size={14} />} /></div></div>
      <div><h3>Your messages to landlords</h3>
        {inq.data?.length ? <div className="stack">{inq.data.map((i: any) => <div className="card flat" key={i.id}><div className="row between"><Link to={`/properties/${i.property_id}`}>View property</Link><Badge tone={i.status === 'replied' ? 'ok' : 'warn'}>{i.status}</Badge></div><p style={{ margin: '.5rem 0' }}>{i.message}</p>{i.landlord_reply && <p className="alert ok" style={{ margin: 0 }}>Reply: {i.landlord_reply}</p>}<span className="small muted">{fmtDateTime(i.created_at)}</span></div>)}</div>
          : <Empty title="No messages yet"><p>Contact a landlord from any listing once your access is active.</p></Empty>}</div>
    </>
  )
}

function Saved() {
  const { profile } = useAuth(); const { entitled } = useEntitled()
  const q = useQuery({ queryKey: ['saved-list', profile?.id, entitled], queryFn: async () => {
    const { data } = await supabase.from('saved_properties').select('property_id, properties(id,title,property_type,region,city,neighbourhood,monthly_rent,bedrooms,bathrooms,availability_status,landlord_verified,is_seed,listing_status,property_images(image_url,is_cover,display_order))').order('created_at', { ascending: false })
    return (data ?? []).map((r: any) => r.properties).filter(Boolean).filter((p: any) => p.listing_status === 'published').map(toCard)
  } })
  if (q.isLoading) return <PropertyCardSkeleton count={3} />
  return (<>
    {!entitled && <div className="alert">Your saved listings are hidden while search access is inactive. <Link to="/tenant/subscription">Renew access</Link></div>}
    {q.data?.length ? <div className="grid cards">{q.data.map((p) => <PropertyCard key={p.id} p={p} />)}</div> : <Empty title="Nothing saved yet"><p>Tap the heart on a property to keep it here.</p><Link className="btn btn-primary" to="/tenant/find"><Search size={16} />Find a house</Link></Empty>}
  </>)
}

function Subscription() {
  const { entitled, subscription } = useEntitled(); const s = useSettings(); const toast = useToast(); const [busy, setBusy] = useState(false)
  const fee = Number(s.data?.tenant_fee_pesewas ?? TENANT_FEE_FALLBACK); const days = Number(s.data?.subscription_days ?? 30)
  const pay = async () => { setBusy(true); try { await startCheckout('tenant_subscription') } catch (e: any) { toast(e.message, 'bad'); setBusy(false) } }
  return (
    <div className="card price-box" style={{ maxWidth: 560 }}>
      {entitled && <p><Badge tone="ok">Active until {fmtDate(subscription?.expires_at)}</Badge></p>}
      <div className="amt">{ghs(fee)}</div><p className="muted">for {days} days of full search access</p>
      <ul style={{ textAlign: 'left', maxWidth: 360, margin: '1rem auto' }}><li>All filters and every listing</li><li>Exact addresses and maps</li><li>Landlord phone and email</li><li>Message landlords and save favourites</li></ul>
      <button className="btn btn-gold btn-block" onClick={pay} disabled={busy}><CreditCard size={18} />{busy ? 'Opening Paystack…' : entitled ? `Renew for ${ghs(fee)}` : `Pay ${ghs(fee)} with Paystack`}</button>
      <p className="hint" style={{ marginTop: '.8rem' }}>Pay with MTN MoMo, Telecel Cash, AirtelTigo Money, Visa or Mastercard. Access starts only after Paystack confirms the payment. Renewing adds days to your current access.</p>
    </div>
  )
}

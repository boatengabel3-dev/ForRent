import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowDown, ArrowUp, Check, MapPin, Star, Trash2, Upload } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { propertySchema, type PropertyForm } from '../../lib/validators'
import { FACILITIES, PROPERTY_TYPES, REGIONS, LANDLORD_FEE_FALLBACK, LISTING_STATUS_LABEL } from '../../lib/constants'
import { ghs } from '../../lib/format'
import { startCheckout } from '../../lib/payments'
import { errMsg, useSettings } from '../../lib/hooks'
import { useToast } from '../../lib/toast'
import { Badge, PageSkeleton } from '../../components/Common'

const STEPS = ['Basics', 'Location', 'Details', 'Photos', 'Rental', 'Payment', 'Review']
const FIELDS: (keyof PropertyForm)[][] = [
  ['title', 'property_type', 'description'], ['region', 'city', 'district', 'neighbourhood', 'address', 'latitude', 'longitude'],
  ['bedrooms', 'bathrooms', 'toilets', 'kitchen', 'furnished', 'parking', 'water', 'electricity', 'security', 'facilities'],
  [], ['monthly_rent_cedi', 'advance_months', 'agency_fee_cedi', 'utilities_note', 'available_from'], [], [],
]
const OK = ['image/jpeg', 'image/png', 'image/webp']
type Img = { key: string; url: string; path?: string; file?: File }
const blank: any = { title: '', property_type: '', description: '', region: '', city: '', district: '', neighbourhood: '', address: '', latitude: '', longitude: '', bedrooms: 1, bathrooms: 1, toilets: 1, kitchen: 'private', furnished: 'unfurnished', parking: false, water: true, electricity: true, security: false, facilities: [], monthly_rent_cedi: '', advance_months: 12, agency_fee_cedi: 0, utilities_note: '', available_from: '' }

function F({ name, label, children, hint, errors }: { name: keyof PropertyForm; label: string; children: React.ReactNode; hint?: string; errors: any }) {
  return <div className="field"><label htmlFor={String(name)}>{label}</label>{children}{hint && <span className="hint">{hint}</span>}{errors[name] && <span className="error">{String(errors[name].message)}</span>}</div>
}

export default function AddProperty() {
  const { id: editId } = useParams(); const nav = useNavigate(); const toast = useToast(); const { profile } = useAuth(); const s = useSettings()
  const fee = Number(s.data?.landlord_fee_pesewas ?? LANDLORD_FEE_FALLBACK)
  const [step, setStep] = useState(0); const [images, setImages] = useState<Img[]>([]); const [removed, setRemoved] = useState<string[]>([])
  const [propId, setPropId] = useState<string | null>(editId ?? null); const [meta, setMeta] = useState<{ status: string; paid: boolean; note?: string } | null>(null)
  const [loading, setLoading] = useState(Boolean(editId)); const [busy, setBusy] = useState(false)
  const { register, control, handleSubmit, trigger, reset, watch, setValue, formState: { errors } } = useForm<PropertyForm>({ resolver: zodResolver(propertySchema) as any, defaultValues: blank })

  useEffect(() => {
    if (!editId) return
    ;(async () => {
      const { data: p } = await supabase.from('properties').select('*, property_images(id,image_url,storage_path,is_cover,display_order)').eq('id', editId).eq('landlord_id', profile!.id).maybeSingle()
      if (!p) { toast('Property not found.', 'bad'); return nav('/landlord/properties') }
      reset({ ...blank, ...p, latitude: p.latitude ?? '', longitude: p.longitude ?? '', district: p.district ?? '', neighbourhood: p.neighbourhood ?? '', utilities_note: p.utilities_note ?? '', available_from: p.available_from ?? '', monthly_rent_cedi: p.monthly_rent / 100, agency_fee_cedi: p.agency_fee / 100 })
      setImages([...p.property_images].sort((a: any, b: any) => Number(b.is_cover) - Number(a.is_cover) || a.display_order - b.display_order).map((i: any) => ({ key: i.id, url: i.image_url, path: i.storage_path })))
      setMeta({ status: p.listing_status, paid: p.listing_paid, note: p.review_note }); setLoading(false)
    })()
  }, [editId])

  const addFiles = (list: FileList | null) => {
    if (!list) return; const next: Img[] = []
    for (const f of Array.from(list)) {
      if (!OK.includes(f.type)) { toast(`${f.name}: use JPG, PNG or WebP.`, 'bad'); continue }
      if (f.size > 5 * 1024 * 1024) { toast(`${f.name} is over 5 MB.`, 'bad'); continue }
      next.push({ key: crypto.randomUUID(), url: URL.createObjectURL(f), file: f })
    }
    setImages((cur) => [...cur, ...next].slice(0, 12))
  }
  const move = (i: number, d: number) => setImages((cur) => { const a = [...cur]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a })
  const makeCover = (i: number) => setImages((cur) => [cur[i], ...cur.filter((_, n) => n !== i)])
  const drop = (i: number) => setImages((cur) => { const g = cur[i]; if (g.path) setRemoved((r) => [...r, g.path!]); return cur.filter((_, n) => n !== i) })

  const next = async () => {
    if (step === 3 && images.length < 1) return toast('Add at least one photograph.', 'bad')
    if (!(await trigger(FIELDS[step]))) return toast('Please fix the highlighted fields.', 'bad')
    setStep(step + 1)
  }

  /** Saves property + photos. Returns the property id. */
  const persist = async (v: PropertyForm) => {
    const row: any = {
      title: v.title, description: v.description, property_type: v.property_type, region: v.region, city: v.city, district: v.district || null, neighbourhood: v.neighbourhood || null, address: v.address,
      latitude: v.latitude === '' ? null : Number(v.latitude), longitude: v.longitude === '' ? null : Number(v.longitude),
      monthly_rent: Math.round(v.monthly_rent_cedi * 100), advance_months: v.advance_months, agency_fee: Math.round(v.agency_fee_cedi * 100), utilities_note: v.utilities_note || null, available_from: v.available_from || null,
      bedrooms: v.bedrooms, bathrooms: v.bathrooms, toilets: v.toilets, kitchen: v.kitchen, furnished: v.furnished, parking: v.parking, water: v.water, electricity: v.electricity, security: v.security, facilities: v.facilities,
    }
    let pid = propId
    if (pid) { const { error } = await supabase.from('properties').update(row).eq('id', pid); if (error) throw error }
    else {
      const { data, error } = await supabase.from('properties').insert({ ...row, landlord_id: profile!.id, listing_status: 'awaiting_payment' }).select('id').single()
      if (error) throw error; pid = data.id; setPropId(pid)
    }
    // photos: upload new files, then rewrite the rows in display order (first = cover)
    const rows: any[] = []
    for (const [n, im] of images.entries()) {
      let url = im.url, path = im.path
      if (im.file) {
        path = `${profile!.id}/${pid}/${im.key}.${im.file.type.split('/')[1]}`
        const up = await supabase.storage.from('property-images').upload(path, im.file, { upsert: true, contentType: im.file.type }); if (up.error) throw up.error
        url = supabase.storage.from('property-images').getPublicUrl(path).data.publicUrl
      }
      rows.push({ property_id: pid, image_url: url, storage_path: path ?? null, is_cover: n === 0, display_order: n })
    }
    const del = await supabase.from('property_images').delete().eq('property_id', pid); if (del.error) throw del.error
    if (rows.length) { const ins = await supabase.from('property_images').insert(rows); if (ins.error) throw ins.error }
    if (removed.length) await supabase.storage.from('property-images').remove(removed)
    setRemoved([]); setImages(rows.map((r, n) => ({ key: images[n].key, url: r.image_url, path: r.storage_path })))
    return pid!
  }

  const payNow = handleSubmit(async (v) => {
    setBusy(true)
    try {
      const pid = await persist(v)
      await startCheckout('property_listing', pid, {
        onVerified: () => {
          toast('Listing payment confirmed. Sent for review.', 'ok')
          nav('/landlord/properties')
        },
      })
    } catch (e) {
      toast(errMsg(e), 'bad')
    } finally {
      setBusy(false)
    }
  }, () => toast('Some required details are missing. Go back and complete them.', 'bad'))

  const saveChanges = handleSubmit(async (v) => {
    setBusy(true)
    try {
      const pid = await persist(v)
      if (meta && ['published', 'rejected', 'changes_requested'].includes(meta.status)) { const { error } = await supabase.from('properties').update({ listing_status: 'pending_approval' }).eq('id', pid); if (error) throw error; toast('Saved. The listing was sent for re-approval.', 'ok') } else toast('Saved.', 'ok')
      nav('/landlord/properties')
    } catch (e) { toast(errMsg(e), 'bad') } finally { setBusy(false) }
  })

  const useMyLocation = () => navigator.geolocation?.getCurrentPosition((p) => { setValue('latitude', Number(p.coords.latitude.toFixed(6)) as any); setValue('longitude', Number(p.coords.longitude.toFixed(6)) as any) }, () => toast('Could not read your location.', 'bad'))
  const lat = watch('latitude'), lng = watch('longitude'); const paid = meta?.paid
  if (loading) return <PageSkeleton />

  return (
    <div className="stack" style={{ maxWidth: 860 }}>
      <div className="wizard-steps" aria-label="Progress">{STEPS.map((t, i) => <div key={t} className={`wz${i === step ? ' on' : ''}${i < step ? ' done' : ''}`}><i>{i < step ? <Check size={14} /> : i + 1}</i>{t}</div>)}</div>
      {meta?.note && <div className="alert bad">Administrator note: {meta.note}</div>}
      <div className="card">
        {step === 0 && <>
          <F errors={errors} name="title" label="Property title"><input id="title" className="input" placeholder="e.g. Spacious 2-bedroom near Sunyani Airport" {...register('title')} /></F>
          <F errors={errors} name="property_type" label="Property type"><select id="property_type" className="input" {...register('property_type')}><option value="">Select…</option>{PROPERTY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></F>
          <F errors={errors} name="description" label="Description"><textarea id="description" className="input" style={{ minHeight: 160 }} {...register('description')} /></F></>}
        {step === 1 && <>
          <div className="form-grid"><F errors={errors} name="region" label="Region"><select id="region" className="input" {...register('region')}><option value="">Select…</option>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select></F>
            <F errors={errors} name="city" label="City or town"><input id="city" className="input" {...register('city')} /></F>
            <F errors={errors} name="district" label="District"><input id="district" className="input" {...register('district')} /></F>
            <F errors={errors} name="neighbourhood" label="Neighbourhood"><input id="neighbourhood" className="input" {...register('neighbourhood')} /></F></div>
          <F errors={errors} name="address" label="Address" hint="Only tenants with active access see the exact address."><input id="address" className="input" {...register('address')} /></F>
          <div className="form-grid"><F errors={errors} name="latitude" label="Latitude (optional)"><input id="latitude" className="input" inputMode="decimal" {...register('latitude')} /></F><F errors={errors} name="longitude" label="Longitude (optional)"><input id="longitude" className="input" inputMode="decimal" {...register('longitude')} /></F></div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={useMyLocation}><MapPin size={14} />Use my current location</button>
          {lat !== '' && lng !== '' && !isNaN(Number(lat)) && <iframe className="map-frame" style={{ marginTop: '1rem' }} title="Map preview" src={`https://maps.google.com/maps?q=${lat},${lng}&z=15&output=embed`} loading="lazy" />}
          <p className="hint">Tip: stand at the property and tap “Use my current location” for the most accurate pin.</p></>}
        {step === 2 && <>
          <div className="form-grid"><F errors={errors} name="bedrooms" label="Bedrooms"><input id="bedrooms" type="number" min={0} className="input" {...register('bedrooms')} /></F><F errors={errors} name="bathrooms" label="Bathrooms"><input id="bathrooms" type="number" min={0} className="input" {...register('bathrooms')} /></F>
            <F errors={errors} name="toilets" label="Toilets"><input id="toilets" type="number" min={0} className="input" {...register('toilets')} /></F>
            <F errors={errors} name="kitchen" label="Kitchen"><select id="kitchen" className="input" {...register('kitchen')}><option value="private">Private</option><option value="shared">Shared</option><option value="none">None</option></select></F>
            <F errors={errors} name="furnished" label="Furnishing"><select id="furnished" className="input" {...register('furnished')}><option value="unfurnished">Unfurnished</option><option value="semi_furnished">Semi-furnished</option><option value="furnished">Furnished</option></select></F></div>
          <div className="row" style={{ gap: '1.4rem', margin: '.5rem 0 1rem' }}>{(['parking', 'water', 'electricity', 'security'] as const).map((k) => <label className="check" key={k}><input type="checkbox" {...register(k)} />{k[0].toUpperCase() + k.slice(1)}</label>)}</div>
          <Controller control={control} name="facilities" render={({ field }) => <div className="chips">{FACILITIES.map((f) => { const on = field.value.includes(f); return <button type="button" key={f} className={`chip${on ? '' : ''}`} aria-pressed={on} onClick={() => field.onChange(on ? field.value.filter((x: string) => x !== f) : [...field.value, f])} style={{ border: 0, cursor: 'pointer', background: on ? 'var(--gold)' : undefined, color: on ? 'var(--forest)' : undefined }}>{f}</button> })}</div>} /></>}
        {step === 3 && <>
          <label className="dropzone" style={{ display: 'block' }}><Upload /><p style={{ margin: '.4rem 0' }}><b>Add photographs</b> (JPG, PNG or WebP, max 5 MB each, up to 12)</p><input type="file" multiple accept={OK.join(',')} onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} /></label>
          <div className="img-grid" style={{ marginTop: '1rem' }}>{images.map((im, i) => (
            <div className="img-tile" key={im.key}><img src={im.url} alt={`Upload ${i + 1}`} />{i === 0 && <span className="badge gold" style={{ position: 'absolute', top: 6, left: 6 }}>Cover</span>}
              <div className="img-tools"><button type="button" aria-label="Move earlier" onClick={() => move(i, -1)}><ArrowUp size={14} /></button><button type="button" aria-label="Make cover" onClick={() => makeCover(i)}><Star size={14} /></button><button type="button" aria-label="Move later" onClick={() => move(i, 1)}><ArrowDown size={14} /></button><button type="button" aria-label="Delete" onClick={() => drop(i)}><Trash2 size={14} /></button></div></div>))}</div></>}
        {step === 4 && <>
          <div className="form-grid"><F errors={errors} name="monthly_rent_cedi" label="Monthly rent (GH₵)"><input id="monthly_rent_cedi" type="number" min={1} step="0.01" className="input" {...register('monthly_rent_cedi')} /></F>
            <F errors={errors} name="advance_months" label="Advance payment (months)"><input id="advance_months" type="number" min={0} max={36} className="input" {...register('advance_months')} /></F>
            <F errors={errors} name="agency_fee_cedi" label="Agency fee (GH₵, if any)"><input id="agency_fee_cedi" type="number" min={0} step="0.01" className="input" {...register('agency_fee_cedi')} /></F>
            <F errors={errors} name="available_from" label="Available from"><input id="available_from" type="date" className="input" {...register('available_from')} /></F></div>
          <F errors={errors} name="utilities_note" label="Utility arrangements"><input id="utilities_note" className="input" placeholder="e.g. Pre-paid meter, tenant pays own bills" {...register('utilities_note')} /></F></>}
        {step === 5 && (paid ? <div className="center stack"><Badge tone="ok">Listing fee already paid</Badge><p>No new payment is needed for this property.</p></div> : (
          <div className="price-box"><p className="muted">Property listing fee</p><div className="amt">{ghs(fee)}</div><p className="muted">One-time fee for this property. Your photos and details are saved first, then you are sent to Paystack. The listing goes to an administrator for approval only after Paystack confirms payment.</p>
            <button type="button" className="btn btn-gold btn-block" disabled={busy || images.length < 1} onClick={payNow}>{busy ? 'Saving & opening Paystack…' : `Save and pay ${ghs(fee)}`}</button></div>))}
        {step === 6 && <div className="stack"><h3>Review</h3>
          <p>Status: <Badge tone="warn">{LISTING_STATUS_LABEL[meta?.status ?? 'awaiting_payment']}</Badge></p>
          {paid ? <p>Saving sends the listing to an administrator for (re-)approval. Approved listings are published publicly.</p> : <p>Your listing is not submitted until the listing fee is paid. Go back to the Payment step.</p>}
          {paid && <button className="btn btn-primary" disabled={busy} onClick={saveChanges}>{busy ? 'Saving…' : 'Save changes'}</button>}</div>}
      </div>
      <div className="row between">
        <button className="btn btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        {step < 5 || (step === 5 && paid) ? <button className="btn btn-primary" onClick={next}>Continue</button> : <span />}
      </div>
    </div>
  )
}

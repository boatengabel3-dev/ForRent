import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { normalizeGhPhone } from '../../lib/format'
import { useToast } from '../../lib/toast'
import { errMsg } from '../../lib/hooks'
import { Badge, PageSkeleton } from '../../components/Common'
import { PROPERTY_TYPES, statusTone } from '../../lib/constants'

const IMG_OK = ['image/jpeg', 'image/png', 'image/webp']

export default function ProfileSettings() {
  const { profile, refreshProfile } = useAuth(); const toast = useToast(); const isL = profile?.role === 'landlord'
  const extra = useQuery({ queryKey: ['role-profile', profile?.id], enabled: isConfigured && Boolean(profile?.id), queryFn: async () => ((await supabase.from(isL ? 'landlord_profiles' : 'tenant_profiles').select('*').maybeSingle()).data ?? null) as any })
  const { register, handleSubmit, reset } = useForm<any>({ values: { full_name: profile?.full_name, phone: profile?.phone ?? '', ...(extra.data ?? {}), budget_min: extra.data?.budget_min ? extra.data.budget_min / 100 : '', budget_max: extra.data?.budget_max ? extra.data.budget_max / 100 : '' } })
  const [busy, setBusy] = useState(false)
  if (!profile || extra.isLoading) return <PageSkeleton />

  const save = async (v: any) => {
    const phone = normalizeGhPhone(v.phone ?? ''); if (!phone) return toast('Enter a valid Ghana phone number.', 'bad')
    if (!v.full_name?.trim()) return toast('Name is required.', 'bad')
    setBusy(true)
    try {
      const a = await supabase.from('profiles').update({ full_name: v.full_name.trim(), phone }).eq('id', profile.id); if (a.error) throw a.error
      const b = isL ? await supabase.from('landlord_profiles').update({ ownership_status: v.ownership_status || null, location: v.location || null }).eq('landlord_id', profile.id)
        : await supabase.from('tenant_profiles').update({ preferred_location: v.preferred_location || null, preferred_type: v.preferred_type || null, budget_min: v.budget_min ? Math.round(v.budget_min * 100) : null, budget_max: v.budget_max ? Math.round(v.budget_max * 100) : null, bedrooms: v.bedrooms === '' || v.bedrooms == null ? null : Number(v.bedrooms) }).eq('tenant_id', profile.id)
      if (b.error) throw b.error
      await refreshProfile(); await extra.refetch(); toast('Profile saved.', 'ok')
    } catch (e) { toast(errMsg(e), 'bad') } finally { setBusy(false) }
  }

  const uploadAvatar = async (f?: File) => {
    if (!f) return; if (!IMG_OK.includes(f.type) || f.size > 2 * 1024 * 1024) return toast('Use a JPG, PNG or WebP image under 2 MB.', 'bad')
    const path = `${profile.id}/avatar-${Date.now()}.${f.type.split('/')[1]}`
    const up = await supabase.storage.from('avatars').upload(path, f, { upsert: true }); if (up.error) return toast(up.error.message, 'bad')
    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
    const r = await supabase.from('profiles').update({ avatar_url: url }).eq('id', profile.id); if (r.error) return toast(r.error.message, 'bad')
    await refreshProfile(); toast('Photo updated.', 'ok')
  }
  const uploadId = async (f?: File) => {
    if (!f) return; if (![...IMG_OK, 'application/pdf'].includes(f.type) || f.size > 5 * 1024 * 1024) return toast('Use a JPG, PNG or PDF under 5 MB.', 'bad')
    const path = `${profile.id}/id-${Date.now()}.${f.name.split('.').pop()}`
    const up = await supabase.storage.from('verification-documents').upload(path, f); if (up.error) return toast(up.error.message, 'bad')
    const r = await supabase.from('landlord_profiles').update({ id_document_path: path, verification_status: 'pending' }).eq('landlord_id', profile.id)
    if (r.error) return toast(r.error.message, 'bad'); await extra.refetch(); toast('Document submitted for review. It stays private.', 'ok')
  }

  return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <form className="card" onSubmit={handleSubmit(save)}>
        <h3>Your details</h3>
        <div className="field"><label htmlFor="p-n">Full name</label><input id="p-n" className="input" {...register('full_name')} /></div>
        <div className="field"><label htmlFor="p-e">Email</label><input id="p-e" className="input" value={profile.email} disabled /></div>
        <div className="field"><label htmlFor="p-p">Phone</label><input id="p-p" className="input" inputMode="tel" {...register('phone')} /></div>
        {isL ? (<>
          <div className="field"><label htmlFor="p-o">Ownership status</label><select id="p-o" className="input" {...register('ownership_status')}><option value="">Select…</option><option value="owner">Owner</option><option value="agent">Agent</option><option value="manager">Property manager</option><option value="family_representative">Family representative</option></select></div>
          <div className="field"><label htmlFor="p-l">Location</label><input id="p-l" className="input" {...register('location')} /></div></>
        ) : (<>
          <div className="field"><label htmlFor="p-pl">Preferred location</label><input id="p-pl" className="input" {...register('preferred_location')} /></div>
          <div className="field"><label htmlFor="p-pt">Preferred property type</label><select id="p-pt" className="input" {...register('preferred_type')}><option value="">No preference</option>{PROPERTY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
          <div className="form-grid"><div className="field"><label htmlFor="p-b1">Budget from (GH₵)</label><input id="p-b1" type="number" min={0} className="input" {...register('budget_min')} /></div><div className="field"><label htmlFor="p-b2">Budget up to (GH₵)</label><input id="p-b2" type="number" min={0} className="input" {...register('budget_max')} /></div></div>
          <div className="field"><label htmlFor="p-bd">Bedrooms</label><input id="p-bd" type="number" min={0} max={20} className="input" {...register('bedrooms')} /></div></>)}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </form>
      <div className="stack">
        <div className="card"><h3>Profile photo</h3><div className="row">{profile.avatar_url ? <img src={profile.avatar_url} alt="Your profile" width={72} height={72} style={{ borderRadius: 18, objectFit: 'cover' }} /> : <div className="logo-mark" style={{ width: 72, height: 72, borderRadius: 18 }}>{profile.full_name?.[0]}</div>}
          <input type="file" accept={IMG_OK.join(',')} onChange={(e) => uploadAvatar(e.target.files?.[0])} aria-label="Upload profile photo" /></div></div>
        {isL && <div className="card"><h3>Identity verification <Badge tone={statusTone(extra.data?.verification_status)}>{extra.data?.verification_status}</Badge></h3>
          <p className="small muted">Optional. Upload a Ghana Card or other ID. It is stored privately and only ForRent administrators can open it. The “Verified landlord” badge is added only after an administrator approves it.</p>
          <input type="file" accept="image/jpeg,image/png,application/pdf" onChange={(e) => uploadId(e.target.files?.[0])} aria-label="Upload identification document" disabled={extra.data?.verification_status === 'verified'} /></div>}
      </div>
    </div>
  )
}

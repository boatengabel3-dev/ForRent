import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import {
  Bell,
  Building2,
  ChevronRight,
  CreditCard,
  Heart,
  LogOut,
  MapPin,
  Mic,
  ShieldCheck,
  Upload,
  Wallet,
} from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { normalizeGhPhone } from '../../lib/format'
import { useToast } from '../../lib/toast'
import { errMsg } from '../../lib/hooks'
import { Badge, PageSkeleton } from '../../components/Common'
import { ThemeToggle } from '../../components/ThemeToggle'
import { AccessibilityBar } from '../../components/AccessibilityBar'
import { PROPERTY_TYPES, statusTone } from '../../lib/constants'
import { TourLauncher } from '../../features/tour/TourLauncher'
import { TOUR_ANCHORS } from '../../features/tour/anchors'

const IMG_OK = ['image/jpeg', 'image/png', 'image/webp']

export default function ProfileSettings() {
  const { profile, refreshProfile, signOut } = useAuth()
  const toast = useToast()
  const isL = profile?.role === 'landlord'
  const isAdmin = profile?.role === 'admin'

  const extra = useQuery({
    queryKey: ['role-profile', profile?.id],
    enabled: isConfigured && Boolean(profile?.id) && !isAdmin,
    queryFn: async () =>
      ((await supabase.from(isL ? 'landlord_profiles' : 'tenant_profiles').select('*').maybeSingle())
        .data ?? null) as any,
  })

  const { register, handleSubmit } = useForm<any>({
    values: {
      full_name: profile?.full_name,
      phone: profile?.phone ?? '',
      ...(extra.data ?? {}),
      budget_min: extra.data?.budget_min ? extra.data.budget_min / 100 : '',
      budget_max: extra.data?.budget_max ? extra.data.budget_max / 100 : '',
    },
  })
  const [busy, setBusy] = useState(false)

  if (!profile || (!isAdmin && extra.isLoading)) return <PageSkeleton />

  const save = async (v: any) => {
    const phone = normalizeGhPhone(v.phone ?? '')
    if (!phone) return toast('Enter a valid Ghana phone number.', 'bad')
    if (!v.full_name?.trim()) return toast('Name is required.', 'bad')
    setBusy(true)
    try {
      const a = await supabase
        .from('profiles')
        .update({ full_name: v.full_name.trim(), phone })
        .eq('id', profile.id)
      if (a.error) throw a.error

      if (!isAdmin) {
        const b = isL
          ? await supabase
              .from('landlord_profiles')
              .update({
                ownership_status: v.ownership_status || null,
                location: v.location || null,
              })
              .eq('landlord_id', profile.id)
          : await supabase
              .from('tenant_profiles')
              .update({
                preferred_location: v.preferred_location || null,
                preferred_type: v.preferred_type || null,
                budget_min: v.budget_min ? Math.round(v.budget_min * 100) : null,
                budget_max: v.budget_max ? Math.round(v.budget_max * 100) : null,
                bedrooms: v.bedrooms === '' || v.bedrooms == null ? null : Number(v.bedrooms),
              })
              .eq('tenant_id', profile.id)
        if (b.error) throw b.error
      }

      await refreshProfile()
      if (!isAdmin) await extra.refetch()
      toast('Profile saved.', 'ok')
    } catch (e) {
      toast(errMsg(e), 'bad')
    } finally {
      setBusy(false)
    }
  }

  const uploadAvatar = async (f?: File) => {
    if (!f) return
    if (!IMG_OK.includes(f.type) || f.size > 2 * 1024 * 1024)
      return toast('Use a JPG, PNG or WebP image under 2 MB.', 'bad')
    const path = `${profile.id}/avatar-${Date.now()}.${f.type.split('/')[1]}`
    const up = await supabase.storage.from('avatars').upload(path, f, { upsert: true })
    if (up.error) return toast(up.error.message, 'bad')
    const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
    const r = await supabase.from('profiles').update({ avatar_url: url }).eq('id', profile.id)
    if (r.error) return toast(r.error.message, 'bad')
    await refreshProfile()
    toast('Photo updated.', 'ok')
  }

  const uploadId = async (f?: File) => {
    if (!f) return
    if (![...IMG_OK, 'application/pdf'].includes(f.type) || f.size > 5 * 1024 * 1024)
      return toast('Use a JPG, PNG or PDF under 5 MB.', 'bad')
    const path = `${profile.id}/id-${Date.now()}.${f.name.split('.').pop()}`
    const up = await supabase.storage.from('verification-documents').upload(path, f)
    if (up.error) return toast(up.error.message, 'bad')
    const r = await supabase
      .from('landlord_profiles')
      .update({ id_document_path: path, verification_status: 'pending' })
      .eq('landlord_id', profile.id)
    if (r.error) return toast(r.error.message, 'bad')
    await extra.refetch()
    toast('Document submitted for review. It stays private.', 'ok')
  }

  const initials = (profile.full_name || profile.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')

  const workspaceLink = isAdmin ? '/admin' : isL ? '/landlord' : '/saved'
  const workspaceLabel = isAdmin
    ? 'Admin Console'
    : isL
      ? 'My Listed Properties'
      : 'Saved Homes'

  return (
    <div className="lg-profile-hub">
      <div className="lg-profile-hero-card">
        <div className="row" style={{ gap: '1rem', alignItems: 'center' }}>
          <div className="lg-profile-avatar-ring">
            {profile.avatar_url ? (
              <img src={profile.avatar_url} alt={profile.full_name || 'Your profile'} />
            ) : (
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: 16,
                  background: 'var(--forest)',
                  color: 'var(--gold)',
                  fontWeight: 800,
                  fontSize: '1.35rem',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                {initials}
              </div>
            )}
          </div>
          <div className="stack" style={{ gap: '.2rem' }}>
            <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '1.18rem', color: 'var(--ink-heading)' }}>
                {profile.full_name}
              </strong>
              <Badge tone="gold">{profile.role}</Badge>
              {isL && extra.data?.verification_status === 'verified' && (
                <Badge tone="ok">
                  <ShieldCheck size={11} /> Verified
                </Badge>
              )}
            </div>
            <div className="small muted">{profile.email}</div>
            {profile.phone && (
              <div className="small" style={{ color: 'var(--ink-accent)' }}>
                {profile.phone}
              </div>
            )}
          </div>
        </div>

        <div className="row" style={{ gap: '.55rem', flexWrap: 'wrap' }}>
          <AccessibilityBar />
          <ThemeToggle />
          <TourLauncher variant="button" label="Replay Platform Tour" />
          <Link to="/payments" className="btn btn-ghost btn-sm">
            <Wallet size={15} /> Payment History
          </Link>
          <Link to="/notifications" className="btn btn-gold btn-sm">
            <Bell size={15} /> Alerts
          </Link>
          <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>
            <LogOut size={15} /> Log out
          </button>
        </div>
      </div>

      <nav className="lg-account-menu-list" aria-label="Account shortcuts">
        <Link to={workspaceLink} className="lg-account-row">
          <span className="row" style={{ gap: '.7rem' }}>
            {isL || isAdmin ? <Building2 size={17} color="#E5BA58" /> : <Heart size={17} color="#E5BA58" />}
            <span>{workspaceLabel}</span>
          </span>
          <ChevronRight size={16} opacity={0.6} />
        </Link>
        {(isL || isAdmin) && (
          <Link to="/saved" className="lg-account-row">
            <span className="row" style={{ gap: '.7rem' }}>
              <Heart size={17} color="#E5BA58" />
              <span>Saved Properties</span>
            </span>
            <ChevronRight size={16} opacity={0.6} />
          </Link>
        )}
        <Link to="/payments" className="lg-account-row">
          <span className="row" style={{ gap: '.7rem' }}>
            <Wallet size={17} color="#E5BA58" />
            <span>Payment History</span>
          </span>
          <ChevronRight size={16} opacity={0.6} />
        </Link>
        <Link to="/notifications" className="lg-account-row">
          <span className="row" style={{ gap: '.7rem' }}>
            <Bell size={17} color="#E5BA58" />
            <span>Alerts &amp; Notifications</span>
          </span>
          <ChevronRight size={16} opacity={0.6} />
        </Link>
        <Link to="/regions" className="lg-account-row">
          <span className="row" style={{ gap: '.7rem' }}>
            <MapPin size={17} color="#E5BA58" />
            <span>Change Region</span>
          </span>
          <ChevronRight size={16} opacity={0.6} />
        </Link>
        <Link to="/ai-chat" className="lg-account-row">
          <span className="row" style={{ gap: '.7rem' }}>
            <Mic size={17} color="#E5BA58" />
            <span>ForRent AI Guide (Twi &amp; English)</span>
          </span>
          <ChevronRight size={16} opacity={0.6} />
        </Link>
        <Link to="/pay" className="lg-account-row" data-tour={TOUR_ANCHORS.SETTINGS_ACCESS_CARD}>
          <span className="row" style={{ gap: '.7rem' }}>
            <CreditCard size={17} color="#E5BA58" />
            <span>Access Pass</span>
          </span>
          <ChevronRight size={16} opacity={0.6} />
        </Link>
      </nav>

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={handleSubmit(save)} data-tour={TOUR_ANCHORS.SETTINGS_PROFILE_FORM}>
          <h3>Account &amp; rental preferences</h3>
          <div className="field">
            <label htmlFor="p-n">Full name</label>
            <input id="p-n" className="input" {...register('full_name')} />
          </div>
          <div className="field">
            <label htmlFor="p-e">Email</label>
            <input id="p-e" className="input" value={profile.email} disabled />
          </div>
          <div className="field">
            <label htmlFor="p-p">Phone</label>
            <input id="p-p" className="input" inputMode="tel" {...register('phone')} />
          </div>
          {!isAdmin &&
            (isL ? (
              <>
                <div className="field">
                  <label htmlFor="p-o">Ownership status</label>
                  <select id="p-o" className="input" {...register('ownership_status')}>
                    <option value="">Select…</option>
                    <option value="owner">Owner</option>
                    <option value="agent">Agent</option>
                    <option value="manager">Property manager</option>
                    <option value="family_representative">Family representative</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="p-l">Location</label>
                  <input id="p-l" className="input" {...register('location')} />
                </div>
              </>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="p-pl">Preferred location</label>
                  <input id="p-pl" className="input" {...register('preferred_location')} />
                </div>
                <div className="field">
                  <label htmlFor="p-pt">Preferred property type</label>
                  <select id="p-pt" className="input" {...register('preferred_type')}>
                    <option value="">No preference</option>
                    {PROPERTY_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="p-b1">Budget from (GH₵)</label>
                    <input id="p-b1" type="number" min={0} className="input" {...register('budget_min')} />
                  </div>
                  <div className="field">
                    <label htmlFor="p-b2">Budget up to (GH₵)</label>
                    <input id="p-b2" type="number" min={0} className="input" {...register('budget_max')} />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="p-bd">Bedrooms</label>
                  <input id="p-bd" type="number" min={0} max={20} className="input" {...register('bedrooms')} />
                </div>
              </>
            ))}
          <button className="btn btn-gold" disabled={busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </form>

        <div className="stack">
          <div className="card stack" style={{ gap: '.75rem' }}>
            <div>
              <h3 style={{ marginBottom: '.25rem' }}>Profile photo</h3>
              <p className="small muted" style={{ margin: 0 }}>
                JPG, PNG or WebP under 2 MB.
              </p>
            </div>
            <div className="row" style={{ gap: '1rem' }}>
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt="Your profile"
                  width={72}
                  height={72}
                  style={{ borderRadius: 18, objectFit: 'cover' }}
                />
              ) : (
                <div
                  className="logo-mark"
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 18,
                    color: 'var(--gold)',
                    fontWeight: 800,
                    fontSize: '1.3rem',
                  }}
                >
                  {initials}
                </div>
              )}
              <label className="btn btn-ghost btn-sm upload-trigger">
                <Upload size={15} />
                <span>Upload new photo</span>
                <input
                  type="file"
                  className="sr-only"
                  accept={IMG_OK.join(',')}
                  onChange={(e) => uploadAvatar(e.target.files?.[0])}
                  aria-label="Upload profile photo"
                />
              </label>
            </div>
          </div>

          {isL && (
            <div className="card stack" style={{ gap: '.75rem' }} data-tour={TOUR_ANCHORS.SETTINGS_ID_VERIFY}>
              <div className="row between">
                <h3 style={{ margin: 0 }}>Identity verification</h3>
                <Badge tone={statusTone(extra.data?.verification_status)}>
                  {extra.data?.verification_status || 'unsubmitted'}
                </Badge>
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                Optional. Upload a Ghana Card or other ID. It is stored privately and only ForRent
                administrators can open it. The “Verified landlord” badge is added only after
                approval.
              </p>
              {extra.data?.verification_status !== 'verified' && (
                <label className="btn btn-gold btn-sm upload-trigger" style={{ justifySelf: 'start' }}>
                  <Upload size={15} />
                  <span>Upload ID document</span>
                  <input
                    type="file"
                    className="sr-only"
                    accept="image/jpeg,image/png,application/pdf"
                    onChange={(e) => uploadId(e.target.files?.[0])}
                    aria-label="Upload identification document"
                  />
                </label>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

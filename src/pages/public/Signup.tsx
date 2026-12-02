import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Building2, KeyRound, MailCheck, ArrowLeft } from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { signupSchema } from '../../lib/validators'
import { normalizeGhPhone } from '../../lib/format'
import { FEATURED_CITIES, PROPERTY_TYPES } from '../../lib/constants'
import { MEDIA } from '../../lib/media'
import { Logo, Kente } from '../../components/Common'

export function AuthArt({ title }: { title: string }) {
  return (
    <aside className="auth-art" aria-hidden={false}>
      <img
        src={MEDIA.authInterior}
        alt="Sunlit modern interior living room in Accra, Ghana"
        className="art-img-el"
        referrerPolicy="no-referrer"
      />
      <div className="adinkra" style={{ position: 'absolute', inset: 0, zIndex: 1, opacity: 0.45 }} />
      <Logo to="/home" />
      {[
        { s: 120, t: '18%', r: '12%' },
        { s: 70, t: '34%', r: '26%' },
        { s: 160, t: '52%', r: '-3%' },
      ].map((d, i) => (
        <motion.span
          key={i}
          className="float"
          style={{ width: d.s, height: d.s, top: d.t, right: d.r }}
          animate={{ y: [0, -12, 0] }}
          transition={{ duration: 7 + i * 2, repeat: Infinity, ease: 'easeInOut' }}
        />
      ))}
      <h2>{title}</h2>
      <p style={{ color: 'rgba(255,255,255,.88)', maxWidth: '40ch' }}>
        A home is more than an address. Find the one that fits your life, or help someone find
        yours.
      </p>
      <div
        style={{
          marginTop: '1.5rem',
          marginLeft: '-3rem',
          marginRight: '-3rem',
          marginBottom: '-3rem',
        }}
      >
        <Kente thick />
      </div>
    </aside>
  )
}

export function GoogleButton({ role }: { role?: 'tenant' | 'landlord' | null }) {
  const go = async () => {
    if (!isConfigured) return
    if (role) localStorage.setItem('fie_role', role)
    else localStorage.removeItem('fie_role')
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${location.origin}/auth/callback` },
    })
  }
  return (
    <button
      type="button"
      className="btn btn-ghost btn-block"
      onClick={go}
      disabled={!isConfigured}
      title={!isConfigured ? 'Connect Supabase to enable Google sign-in' : undefined}
    >
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
        <path
          fill="#EA4335"
          d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"
        />
        <path
          fill="#FBBC05"
          d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"
        />
      </svg>
      Continue with Google
    </button>
  )
}

type Role = 'tenant' | 'landlord'
function AcctCard({
  role,
  setRole,
  r,
  title,
  desc,
  btn,
  Icon,
  img,
}: {
  role: Role | null
  setRole: (r: Role) => void
  r: Role
  title: string
  desc: string
  btn: string
  Icon: any
  img?: string
}) {
  const [imgErr, setImgErr] = useState(false)
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      className={`acct${role === r ? ' sel' : ''}`}
      onClick={() => setRole(r)}
      aria-pressed={role === r}
    >
      <div className="acct-visual">
        {img && !imgErr ? (
          <img
            src={img}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
          />
        ) : (
          <Icon size={38} />
        )}
      </div>
      <AnimatePresence>
        {role === r && (
          <motion.span
            className="acct-tick"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ scale: 0 }}
          >
            <Check size={16} />
          </motion.span>
        )}
      </AnimatePresence>
      <div className="acct-body">
        <h3>{title}</h3>
        <p>{desc}</p>
        <span className={`btn btn-sm ${role === r ? 'btn-gold' : 'btn-ghost'}`}>
          {role === r ? 'Selected' : btn}
        </span>
      </div>
    </motion.button>
  )
}

export default function Signup() {
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const initial = sp.get('role')
  const [role, setRole] = useState<Role | null>(
    initial === 'tenant' || initial === 'landlord' ? initial : null
  )
  const [serverErr, setServerErr] = useState('')
  const [sent, setSent] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof signupSchema>>({ resolver: zodResolver(signupSchema) })

  const onSubmit = async (v: z.infer<typeof signupSchema>) => {
    setServerErr('')
    if (!isConfigured) {
      return setServerErr(
        'Connect Supabase credentials in environment settings to register an account.'
      )
    }
    if (!role) return setServerErr('Choose an account type first.')
    if (role === 'landlord' && (!v.ownership_status || !v.location?.trim()))
      return setServerErr('Landlords: please tell us your ownership status and location.')
    const num = (x: unknown) => (x === '' || x == null ? '' : String(Math.round(Number(x) * 100)))
    const data: Record<string, string> = {
      full_name: v.full_name,
      phone: normalizeGhPhone(v.phone)!,
      role,
    }
    if (role === 'tenant')
      Object.assign(data, {
        preferred_location: v.preferred_location ?? '',
        preferred_type: v.preferred_type ?? '',
        budget_min: num(v.budget_min),
        budget_max: num(v.budget_max),
        bedrooms: v.bedrooms === '' || v.bedrooms == null ? '' : String(v.bedrooms),
      })
    else
      Object.assign(data, { ownership_status: v.ownership_status!, location: v.location! })
    const { data: res, error } = await supabase.auth.signUp({
      email: v.email,
      password: v.password,
      options: { data, emailRedirectTo: `${location.origin}/auth/callback` },
    })
    if (error) return setServerErr(error.message)
    if (res.user && res.user.identities?.length === 0)
      return setServerErr('An account with this email already exists. Try logging in.')
    if (res.session) return nav('/auth/callback')
    setSent(v.email)
  }

  return (
    <div className="auth">
      <AuthArt title="Your next home is waiting." />
      <div className="auth-pane">
        <motion.div
          className="auth-card glass"
          style={{ width: 'min(580px,100%)' }}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          {sent ? (
            <div className="center stack">
              <MailCheck size={44} color="#123C32" />
              <h2>Check your email</h2>
              <p>
                We sent a confirmation link to <b>{sent}</b>. Open it to activate your account,
                then log in.
              </p>
              <Link className="btn btn-primary" to="/login">
                Go to login
              </Link>
            </div>
          ) : (
            <>
              <div className="row between" style={{ marginBottom: '.8rem' }}>
                <Link to="/" className="auth-back-link">
                  <ArrowLeft size={15} />
                  Back to Welcome
                </Link>
              </div>
              <h2 style={{ fontSize: '1.9rem' }}>Create your account</h2>
              <div className="acct-grid">
                <AcctCard
                  role={role}
                  setRole={setRole}
                  r="tenant"
                  title="Find Your Next Home."
                  desc="Discover comfortable and affordable rental properties across Ghana."
                  btn="Continue as Tenant"
                  Icon={KeyRound}
                  img={MEDIA.tenantCard}
                />
                <AcctCard
                  role={role}
                  setRole={setRole}
                  r="landlord"
                  title="List Your Property."
                  desc="Reach people searching for rental properties and manage your listings easily."
                  btn="Continue as Landlord"
                  Icon={Building2}
                  img={MEDIA.landlordCard}
                />
              </div>
              <AnimatePresence>
                {role && (
                  <motion.form
                    key={role}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    onSubmit={handleSubmit(onSubmit)}
                    noValidate
                    style={{ overflow: 'hidden' }}
                  >
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="s-name">Full name</label>
                        <input
                          id="s-name"
                          className="input"
                          autoComplete="name"
                          {...register('full_name')}
                        />
                        {errors.full_name && (
                          <span className="error">{errors.full_name.message}</span>
                        )}
                      </div>
                      <div className="field">
                        <label htmlFor="s-phone">Phone number</label>
                        <input
                          id="s-phone"
                          className="input"
                          inputMode="tel"
                          placeholder="024 123 4567 or +233…"
                          autoComplete="tel"
                          {...register('phone')}
                        />
                        {errors.phone && <span className="error">{errors.phone.message}</span>}
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="s-email">Email address</label>
                      <input
                        id="s-email"
                        type="email"
                        className="input"
                        autoComplete="email"
                        {...register('email')}
                      />
                      {errors.email && <span className="error">{errors.email.message}</span>}
                    </div>
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="s-pw">Password</label>
                        <input
                          id="s-pw"
                          type="password"
                          className="input"
                          autoComplete="new-password"
                          {...register('password')}
                        />
                        {errors.password && (
                          <span className="error">{errors.password.message}</span>
                        )}
                      </div>
                      <div className="field">
                        <label htmlFor="s-cpw">Confirm password</label>
                        <input
                          id="s-cpw"
                          type="password"
                          className="input"
                          autoComplete="new-password"
                          {...register('confirm')}
                        />
                        {errors.confirm && (
                          <span className="error">{errors.confirm.message}</span>
                        )}
                      </div>
                    </div>
                    {role === 'tenant' ? (
                      <div className="form-grid">
                        <div className="field">
                          <label htmlFor="s-loc">Preferred location</label>
                          <input
                            id="s-loc"
                            className="input"
                            list="cities"
                            {...register('preferred_location')}
                          />
                          <datalist id="cities">
                            {FEATURED_CITIES.map((c) => (
                              <option key={c.city} value={c.city} />
                            ))}
                          </datalist>
                        </div>
                        <div className="field">
                          <label htmlFor="s-type">Preferred property type</label>
                          <select id="s-type" className="input" {...register('preferred_type')}>
                            <option value="">No preference</option>
                            {PROPERTY_TYPES.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor="s-bmin">Budget from (GH₵ / month)</label>
                          <input
                            id="s-bmin"
                            type="number"
                            min={0}
                            className="input"
                            {...register('budget_min')}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="s-bmax">Budget up to (GH₵ / month)</label>
                          <input
                            id="s-bmax"
                            type="number"
                            min={0}
                            className="input"
                            {...register('budget_max')}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="s-beds">Bedrooms</label>
                          <input
                            id="s-beds"
                            type="number"
                            min={0}
                            max={20}
                            className="input"
                            {...register('bedrooms')}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="form-grid">
                        <div className="field">
                          <label htmlFor="s-own">Your ownership status</label>
                          <select id="s-own" className="input" {...register('ownership_status')}>
                            <option value="">Select…</option>
                            <option value="owner">I own the property</option>
                            <option value="agent">Real estate agent</option>
                            <option value="manager">Property manager</option>
                            <option value="family_representative">Family representative</option>
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor="s-lloc">Your location</label>
                          <input
                            id="s-lloc"
                            className="input"
                            placeholder="City or town"
                            {...register('location')}
                          />
                        </div>
                        <p className="hint" style={{ gridColumn: '1 / -1', marginTop: '-.4rem' }}>
                          You can add a profile photo and optional identification in Profile
                          Settings after confirming your email.
                        </p>
                      </div>
                    )}
                    {serverErr && (
                      <p className="alert bad" role="alert">
                        {serverErr}
                      </p>
                    )}
                    <button className="btn btn-primary btn-block" disabled={isSubmitting}>
                      {isSubmitting ? 'Creating account…' : `Create ${role} account`}
                    </button>
                    <div className="divider-or">or</div>
                    <GoogleButton role={role} />
                  </motion.form>
                )}
              </AnimatePresence>
              {!role && <p className="hint center">Choose an account type to continue.</p>}
              <p className="small center" style={{ marginTop: '1rem' }}>
                Already have an account? <Link to="/login">Log in</Link>
              </p>
              <p className="hint center">
                By signing up you agree to the <Link to="/terms">Terms</Link> and{' '}
                <Link to="/privacy">Privacy Policy</Link>.
              </p>
            </>
          )}
        </motion.div>
      </div>
    </div>
  )
}

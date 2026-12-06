import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Building2,
  Check,
  KeyRound,
  Lock,
  Mail,
  MailCheck,
  Phone,
  User,
} from 'lucide-react'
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

      <div className="auth-art-top">
        <Logo to="/" />
      </div>

      <div className="auth-art-body">
        <h2>{title}</h2>
        <p className="auth-art-desc">
          A home is more than an address. Find the one that fits your life, or help someone find
          yours.
        </p>
        <div className="auth-art-kente">
          <Kente thick />
        </div>
      </div>
    </aside>
  )
}

const GoogleIcon = () => (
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
)

export function GoogleButton({
  role,
  redirectTo,
}: {
  role?: 'tenant' | 'landlord' | null
  redirectTo?: string
}) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [iframeUrl, setIframeUrl] = useState('')
  const mounted = useRef(true)

  const inIframe = typeof window !== 'undefined' && window.self !== window.top

  const syncIntent = () => {
    localStorage.setItem('fie_oauth_pending', '1')
    if (role) localStorage.setItem('fie_role', role)
    else localStorage.removeItem('fie_role')

    if (redirectTo && redirectTo.startsWith('/')) {
      localStorage.setItem('fie_redirect', redirectTo)
    } else {
      localStorage.removeItem('fie_redirect')
    }
  }

  const rootRedirect = typeof window !== 'undefined' ? `${window.location.origin}/` : '/'

  const prepareOAuthUrl = async () => {
    if (!isConfigured) return ''
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: rootRedirect,
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' },
      },
    })
    if (!mounted.current) return ''
    if (error) {
      const msg = error.message.toLowerCase()
      setErr(
        msg.includes('provider') || msg.includes('enabled')
          ? 'Google sign-in is not enabled in Supabase yet. Enable Google under Authentication → Providers in your Supabase dashboard.'
          : error.message
      )
      return ''
    }
    if (data?.url) {
      setIframeUrl(data.url)
      return data.url
    }
    return ''
  }

  useEffect(() => {
    mounted.current = true
    if (inIframe && isConfigured) {
      prepareOAuthUrl()
    }
    return () => {
      mounted.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inIframe])

  const go = async () => {
    if (!isConfigured || busy) return
    setErr('')
    setBusy(true)
    try {
      syncIntent()
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: rootRedirect,
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
        },
      })
      if (error) {
        const msg = error.message.toLowerCase()
        setErr(
          msg.includes('provider') || msg.includes('enabled')
            ? 'Google sign-in is not enabled in Supabase yet. Enable Google under Authentication → Providers in your Supabase dashboard.'
            : error.message
        )
        setBusy(false)
        return
      }
      if (!data?.url) {
        setErr('Could not start Google sign-in. Please check your Supabase URL configuration.')
        setBusy(false)
        return
      }
      window.location.assign(data.url)
    } catch (e: any) {
      setErr(e?.message || 'Unable to start Google sign-in.')
      setBusy(false)
    }
  }

  return (
    <div className="stack" style={{ gap: '.6rem' }}>
      {inIframe && iframeUrl ? (
        <a
          href={iframeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-ghost btn-block"
          onClick={() => {
            syncIntent()
            setTimeout(() => {
              if (mounted.current) prepareOAuthUrl()
            }, 1500)
          }}
        >
          <GoogleIcon />
          Continue with Google
        </a>
      ) : (
        <button
          type="button"
          className="btn btn-ghost btn-block"
          onClick={go}
          disabled={!isConfigured || busy || (inIframe && !err && !iframeUrl)}
          title={!isConfigured ? 'Connect Supabase to enable Google sign-in' : undefined}
        >
          <GoogleIcon />
          {busy ? 'Connecting to Google…' : 'Continue with Google'}
        </button>
      )}

      {err && (
        <p className="alert bad" role="alert" style={{ margin: 0 }}>
          {err}
        </p>
      )}
    </div>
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
      whileHover={{ y: -4, scale: 1.015 }}
      whileTap={{ scale: 0.97, y: 1 }}
      transition={{ type: 'spring', stiffness: 340, damping: 24 }}
      style={{ transformPerspective: 850 }}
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
      options: { data, emailRedirectTo: `${location.origin}/` },
    })
    if (error) return setServerErr(error.message)
    if (res.user && res.user.identities?.length === 0)
      return setServerErr('An account with this email already exists. Try logging in.')
    if (res.session) return nav('/auth/callback')
    setSent(v.email)
  }

  return (
    <div className="auth-liquid-shell">
      <img
        src={MEDIA.authInterior}
        alt="Sunlit modern interior living room in Accra, Ghana"
        className="auth-liquid-bg"
        referrerPolicy="no-referrer"
      />
      <div className="auth-liquid-scrim" aria-hidden="true" />

      <header className="auth-liquid-topbar">
        <Logo to="/" />
        <div className="row" style={{ gap: '.5rem' }}>
          <span className="nav-currency-pill">GH₵</span>
          <Link to="/login" className="btn btn-gold btn-sm nav-cta">
            Log In
          </Link>
        </div>
      </header>

      <main className="auth-liquid-main">
        <div className="auth-liquid-hero-copy">
          <h1>Create Your Account</h1>
          <p>Your next home is waiting in Ghana</p>
        </div>

        <motion.div
          className="auth-liquid-card wide"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          {sent ? (
            <div className="center stack" style={{ paddingBlock: '1rem' }}>
              <MailCheck size={44} color="#E5BA58" />
              <h2 style={{ color: '#FFFFFF', margin: 0 }}>Check your email</h2>
              <p style={{ color: 'rgba(247,246,241,0.82)', maxWidth: '40ch' }}>
                We sent a confirmation link to <b>{sent}</b>. Open it to activate your account,
                then log in.
              </p>
              <Link className="btn btn-gold" to="/login">
                Go to login
              </Link>
            </div>
          ) : (
            <>
              <div className="row between" style={{ marginBottom: '.85rem' }}>
                <Link to="/" className="auth-back-link" style={{ color: '#E5BA58' }}>
                  <ArrowLeft size={15} />
                  Back to Welcome
                </Link>
                <span className="small" style={{ color: 'rgba(247,246,241,0.7)' }}>
                  Step 1 of 2
                </span>
              </div>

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
                    <GoogleButton role={role} />
                    <div className="divider-or">or sign up with email</div>
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="s-name">Full name</label>
                        <div className="lg-icon-input">
                          <User size={16} aria-hidden="true" />
                          <input
                            id="s-name"
                            className="input"
                            autoComplete="name"
                            placeholder="Kwame Boateng"
                            {...register('full_name')}
                          />
                        </div>
                        {errors.full_name && (
                          <span className="error">{errors.full_name.message}</span>
                        )}
                      </div>
                      <div className="field">
                        <label htmlFor="s-phone">Phone number</label>
                        <div className="lg-icon-input">
                          <Phone size={16} aria-hidden="true" />
                          <input
                            id="s-phone"
                            className="input"
                            inputMode="tel"
                            placeholder="024 123 4567 or +233…"
                            autoComplete="tel"
                            {...register('phone')}
                          />
                        </div>
                        {errors.phone && <span className="error">{errors.phone.message}</span>}
                      </div>
                    </div>

                    <div className="field">
                      <label htmlFor="s-email">Email address</label>
                      <div className="lg-icon-input">
                        <Mail size={16} aria-hidden="true" />
                        <input
                          id="s-email"
                          type="email"
                          className="input"
                          autoComplete="email"
                          placeholder="name@example.com"
                          {...register('email')}
                        />
                      </div>
                      {errors.email && <span className="error">{errors.email.message}</span>}
                    </div>

                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="s-pw">Password</label>
                        <div className="lg-icon-input">
                          <Lock size={16} aria-hidden="true" />
                          <input
                            id="s-pw"
                            type="password"
                            className="input"
                            autoComplete="new-password"
                            placeholder="Create password"
                            {...register('password')}
                          />
                        </div>
                        {errors.password && (
                          <span className="error">{errors.password.message}</span>
                        )}
                      </div>
                      <div className="field">
                        <label htmlFor="s-cpw">Confirm password</label>
                        <div className="lg-icon-input">
                          <Lock size={16} aria-hidden="true" />
                          <input
                            id="s-cpw"
                            type="password"
                            className="input"
                            autoComplete="new-password"
                            placeholder="Repeat password"
                            {...register('confirm')}
                          />
                        </div>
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
                            placeholder="e.g. East Legon, Accra"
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
                        <p
                          className="hint"
                          style={{
                            gridColumn: '1 / -1',
                            marginTop: '-.4rem',
                            color: 'rgba(247,246,241,0.72)',
                          }}
                        >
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

                    <button className="btn btn-gold btn-block" disabled={isSubmitting}>
                      {isSubmitting ? 'Creating account…' : `Create ${role} account`}
                    </button>
                  </motion.form>
                )}
              </AnimatePresence>

              {!role && (
                <p className="hint center" style={{ color: 'rgba(247,246,241,0.76)' }}>
                  Choose an account type to continue.
                </p>
              )}
            </>
          )}
        </motion.div>

        {!sent && (
          <div className="auth-liquid-alt-row" style={{ width: 'min(600px, 100%)' }}>
            <p className="small center" style={{ margin: 0, color: 'rgba(247,246,241,0.85)' }}>
              Already have an account?{' '}
              <Link to="/login" style={{ color: '#E5BA58', fontWeight: 700 }}>
                Log in
              </Link>
            </p>
            <p className="hint center" style={{ margin: 0, color: 'rgba(247,246,241,0.68)' }}>
              By signing up you agree to the{' '}
              <Link to="/terms" style={{ color: '#E5BA58' }}>
                Terms
              </Link>{' '}
              and{' '}
              <Link to="/privacy" style={{ color: '#E5BA58' }}>
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        )}
      </main>
    </div>
  )
}

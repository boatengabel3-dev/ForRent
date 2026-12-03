import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Building2, KeyRound } from 'lucide-react'
import { initialAuthParams, supabase } from '../../lib/supabase'
import { useAuth, homeFor } from '../../context/AuthContext'
import { AuthArt } from './Signup'
import { PageSkeleton } from '../../components/Common'

function parseAuthParams(search: string, hash: string) {
  const sp = new URLSearchParams(search)
  const hp = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)
  return {
    accessToken: hp.get('access_token') || '',
    refreshToken: hp.get('refresh_token') || '',
    code: sp.get('code') || '',
    error:
      sp.get('error_description') ||
      hp.get('error_description') ||
      sp.get('error') ||
      hp.get('error') ||
      '',
  }
}

const AUTH_ROUTES = new Set([
  '/',
  '/login',
  '/signup',
  '/auth/callback',
  '/forgot-password',
  '/reset-password',
])

function resolvePostAuthTarget(savedRedirect: string | null, role?: string | null): string {
  if (!savedRedirect || !savedRedirect.startsWith('/') || AUTH_ROUTES.has(savedRedirect)) {
    return role ? homeFor(role as any) : '/home'
  }
  if (savedRedirect.startsWith('/admin') && role !== 'admin') {
    return '/home'
  }
  if ((savedRedirect.startsWith('/tenant') || savedRedirect.startsWith('/landlord')) && role && !savedRedirect.startsWith('/' + role)) {
    return '/home'
  }
  return savedRedirect
}

export default function AuthExtra({ mode }: { mode: string }) {
  const nav = useNavigate()
  const loc = useLocation()
  const { session, profile, loading, profileMissing, refreshProfile, signOut } = useAuth()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [needsRoleChoice, setNeedsRoleChoice] = useState(false)
  const [choosingRole, setChoosingRole] = useState(false)
  const [resolvingToken, setResolvingToken] = useState(() => mode === 'callback')
  const [tokenError, setTokenError] = useState('')
  const tokenPromiseRef = useRef<Promise<string> | null>(null)

  // Step 1: Parse and apply Supabase session tokens from URL hash (#access_token / #refresh_token)
  // or PKCE query (?code=) cleanly before checking AuthContext state.
  useEffect(() => {
    if (mode !== 'callback') {
      setResolvingToken(false)
      return
    }

    let active = true

    if (!tokenPromiseRef.current) {
      tokenPromiseRef.current = (async (): Promise<string> => {
        const search = loc.search || initialAuthParams.search || window.location.search
        const hash = loc.hash || initialAuthParams.hash || window.location.hash
        const parsed = parseAuthParams(search, hash)

        initialAuthParams.search = ''
        initialAuthParams.hash = ''

        if (parsed.error) {
          return parsed.error
        }

        try {
          // Wait for Supabase client initialization (detectSessionInUrl) first.
          const { data: existing } = await supabase.auth.getSession()

          if (!existing.session) {
            if (parsed.accessToken && parsed.refreshToken) {
              const { error } = await supabase.auth.setSession({
                access_token: parsed.accessToken,
                refresh_token: parsed.refreshToken,
              })
              if (error) return error.message
            } else if (parsed.code) {
              const { error } = await supabase.auth.exchangeCodeForSession(parsed.code)
              if (error) {
                const { data: recheck } = await supabase.auth.getSession()
                if (!recheck.session) return error.message
              }
            }
          }

          // Scrub sensitive OAuth tokens from the browser address bar once parsed.
          if (
            window.location.hash.includes('access_token=') ||
            window.location.search.includes('code=')
          ) {
            window.history.replaceState({}, '', '/auth/callback')
          }
          return ''
        } catch (e: any) {
          return e?.message || 'Unable to complete Google sign-in.'
        }
      })()
    }

    tokenPromiseRef.current.then((errMsg) => {
      if (!active) return
      if (errMsg) setTokenError(errMsg)
      setResolvingToken(false)
    })

    return () => {
      active = false
    }
  }, [mode, loc.search, loc.hash])

  // Step 2: Once tokens are resolved and session/profile are loaded, lock initial role (or prompt) and redirect.
  useEffect(() => {
    if (mode !== 'callback' || resolvingToken || loading || tokenError) return
    localStorage.removeItem('fie_oauth_pending')

    if (!session) {
      const t = setTimeout(() => {
        nav('/login', {
          replace: true,
          state: {
            oauthError:
              'Google sign-in did not complete. Verify that Google OAuth is enabled and your current app URL is added under Supabase Authentication → URL Configuration.',
          },
        })
      }, 1500)
      return () => clearTimeout(t)
    }

    if (!profile) return

    let cancelled = false
    ;(async () => {
      const chosen = localStorage.getItem('fie_role')
      const savedRedirect = localStorage.getItem('fie_redirect')

      if (!profile.role_locked) {
        if (chosen === 'tenant' || chosen === 'landlord') {
          const { error } = await supabase.rpc('choose_initial_role', { p_role: chosen })
          if (error) {
            if (!cancelled) setErr(error.message)
            return
          }
          await refreshProfile()
          localStorage.removeItem('fie_role')
          localStorage.removeItem('fie_redirect')
          if (!cancelled) {
            nav(resolvePostAuthTarget(savedRedirect, chosen), { replace: true })
          }
          return
        }
        // New Google user signed in from /login without pre-selecting Tenant or Landlord
        if (!cancelled) setNeedsRoleChoice(true)
        return
      }

      localStorage.removeItem('fie_role')
      localStorage.removeItem('fie_redirect')
      if (!cancelled) {
        nav(resolvePostAuthTarget(savedRedirect, profile.role), { replace: true })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [
    mode,
    resolvingToken,
    loading,
    tokenError,
    session,
    profile?.id,
    profile?.role,
    profile?.role_locked,
    nav,
    refreshProfile,
  ])

  const selectGoogleRole = async (r: 'tenant' | 'landlord') => {
    setChoosingRole(true)
    setErr('')
    const { error } = await supabase.rpc('choose_initial_role', { p_role: r })
    if (error) {
      setErr(error.message)
      setChoosingRole(false)
      return
    }
    await refreshProfile()
    const savedRedirect = localStorage.getItem('fie_redirect')
    localStorage.removeItem('fie_role')
    localStorage.removeItem('fie_redirect')
    nav(resolvePostAuthTarget(savedRedirect, r), { replace: true })
  }

  if (mode === 'callback') {
    if (tokenError) {
      return (
        <div className="auth">
          <AuthArt title="Let’s try signing in again." />
          <div className="auth-pane">
            <div className="auth-card glass stack">
              <h2>Google sign-in could not complete</h2>
              <p className="alert bad" role="alert">
                {tokenError}
              </p>
              <Link to="/login" className="btn btn-primary btn-block">
                Back to Sign In
              </Link>
            </div>
          </div>
        </div>
      )
    }

    if (session && profileMissing) {
      return (
        <div className="auth">
          <AuthArt title="Finish setting up your account." />
          <div className="auth-pane">
            <div className="auth-card glass stack">
              <h2>Profile could not be loaded</h2>
              <p className="alert bad" role="alert">
                You authenticated with Google ({session.user.email}), but your profile record was
                not found in Supabase. Run the database setup script (`supabase/full_setup.sql`) in
                your Supabase SQL Editor, then tap Retry.
              </p>
              <div className="row">
                <button type="button" className="btn btn-primary" onClick={refreshProfile}>
                  Retry
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={async () => {
                    await signOut()
                    nav('/login', { replace: true })
                  }}
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          </div>
        </div>
      )
    }

    if (needsRoleChoice) {
      return (
        <div className="auth">
          <AuthArt title="Almost there — choose how you’ll use ForRent." />
          <div className="auth-pane">
            <div className="auth-card glass stack">
              <h2>Choose your account type</h2>
              <p className="muted small" style={{ marginBottom: '.25rem' }}>
                Signed in as <b>{profile?.email}</b>. Select whether you are looking for a rental
                home or listing a property.
              </p>
              {err && (
                <p className="alert bad" role="alert">
                  {err}
                </p>
              )}
              <div className="acct-grid">
                <button
                  type="button"
                  className="acct"
                  disabled={choosingRole}
                  onClick={() => selectGoogleRole('tenant')}
                >
                  <div className="acct-visual">
                    <KeyRound size={36} />
                  </div>
                  <div className="acct-body">
                    <h3>Tenant</h3>
                    <p>Search and save verified rental homes across Ghana.</p>
                    <span className="btn btn-sm btn-primary">Continue as Tenant</span>
                  </div>
                </button>

                <button
                  type="button"
                  className="acct"
                  disabled={choosingRole}
                  onClick={() => selectGoogleRole('landlord')}
                >
                  <div className="acct-visual">
                    <Building2 size={36} />
                  </div>
                  <div className="acct-body">
                    <h3>Landlord</h3>
                    <p>List properties and connect directly with tenants.</p>
                    <span className="btn btn-sm btn-gold">Continue as Landlord</span>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )
    }

    return <PageSkeleton />
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    setMsg('')
    if (mode === 'forgot') {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${location.origin}/?auth=reset`,
      })
      error
        ? setErr(error.message)
        : setMsg('If that email has an account, a reset link is on its way.')
    } else {
      if (pw.length < 8) {
        setErr('Use at least 8 characters.')
        setBusy(false)
        return
      }
      const { error } = await supabase.auth.updateUser({ password: pw })
      if (error) setErr(error.message)
      else {
        setMsg('Password updated. Redirecting…')
        setTimeout(() => nav(homeFor(profile?.role), { replace: true }), 1200)
      }
    }
    setBusy(false)
  }

  return (
    <div className="auth">
      <AuthArt title="We’ll get you back in." />
      <div className="auth-pane">
        <form className="auth-card glass" onSubmit={submit}>
          <h2>{mode === 'forgot' ? 'Forgot password' : 'Choose a new password'}</h2>
          {mode === 'forgot' ? (
            <div className="field">
              <label htmlFor="fe">Email</label>
              <input
                id="fe"
                type="email"
                required
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          ) : !session ? (
            <p className="alert">Open this page from the link in your reset email.</p>
          ) : (
            <div className="field">
              <label htmlFor="np">New password</label>
              <input
                id="np"
                type="password"
                required
                minLength={8}
                className="input"
                autoComplete="new-password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
              />
            </div>
          )}
          {err && (
            <p className="alert bad" role="alert">
              {err}
            </p>
          )}
          {msg && (
            <p className="alert ok" role="status">
              {msg}
            </p>
          )}
          <button className="btn btn-primary btn-block" disabled={busy || (mode === 'reset' && !session)}>
            {mode === 'forgot' ? 'Send reset link' : 'Update password'}
          </button>
          <p className="small center" style={{ marginTop: '1rem' }}>
            <Link to="/login">Back to login</Link>
          </p>
        </form>
      </div>
    </div>
  )
}

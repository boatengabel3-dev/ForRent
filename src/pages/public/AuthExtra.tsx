import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Building2, KeyRound } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth, homeFor } from '../../context/AuthContext'
import { AuthArt } from './Signup'
import { PageSkeleton } from '../../components/Common'

function readOAuthError(search: string, hash: string): string {
  const sp = new URLSearchParams(search)
  const hp = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)
  return (
    sp.get('error_description') ||
    hp.get('error_description') ||
    sp.get('error') ||
    hp.get('error') ||
    ''
  )
}

export default function AuthExtra({ mode }: { mode: string }) {
  const nav = useNavigate()
  const loc = useLocation()
  const [sp] = useSearchParams()
  const { session, profile, loading, profileMissing, refreshProfile, signOut } = useAuth()
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [needsRoleChoice, setNeedsRoleChoice] = useState(false)
  const [choosingRole, setChoosingRole] = useState(false)

  const oauthErr = mode === 'callback' ? readOAuthError(loc.search, loc.hash) : ''

  useEffect(() => {
    if (mode !== 'callback' || loading || oauthErr) return
    localStorage.removeItem('fie_oauth_pending')
    if (!session) {
      const hasCode = sp.has('code') || loc.hash.includes('access_token=')
      const t = setTimeout(
        () =>
          nav('/login', {
            replace: true,
            state: {
              oauthError:
                'Google sign-in did not complete. Verify that Google OAuth is enabled and your current app URL is added under Supabase Authentication → URL Configuration.',
            },
          }),
        hasCode ? 4500 : 1800,
      )
      return () => clearTimeout(t)
    }
    if (!profile) return

    let cancelled = false
    ;(async () => {
      const chosen = localStorage.getItem('fie_role')
      const savedRedirect = localStorage.getItem('fie_redirect')

      if (!profile.role_locked) {
        if (chosen === 'tenant' || chosen === 'landlord') {
          await supabase.rpc('choose_initial_role', { p_role: chosen })
          await refreshProfile()
          localStorage.removeItem('fie_role')
          localStorage.removeItem('fie_redirect')
          if (!cancelled) {
            nav(savedRedirect || homeFor(chosen), { replace: true })
          }
          return
        }
        // New Google user signed in from /login without pre-selecting a role
        if (!cancelled) setNeedsRoleChoice(true)
        return
      }

      localStorage.removeItem('fie_role')
      localStorage.removeItem('fie_redirect')
      const isDash =
        savedRedirect?.startsWith('/tenant') ||
        savedRedirect?.startsWith('/landlord') ||
        savedRedirect?.startsWith('/admin')
      const target =
        savedRedirect && (!isDash || savedRedirect.startsWith('/' + profile.role))
          ? savedRedirect
          : '/home'
      if (!cancelled) nav(target, { replace: true })
    })()

    return () => {
      cancelled = true
    }
  }, [mode, loading, oauthErr, session, profile?.id, profile?.role, profile?.role_locked, sp, loc.hash, nav, refreshProfile])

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
    nav(savedRedirect || homeFor(r), { replace: true })
  }

  if (mode === 'callback') {
    if (oauthErr) {
      return (
        <div className="auth">
          <AuthArt title="Let’s try signing in again." />
          <div className="auth-pane">
            <div className="auth-card glass stack">
              <h2>Google sign-in could not complete</h2>
              <p className="alert bad" role="alert">
                {oauthErr}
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

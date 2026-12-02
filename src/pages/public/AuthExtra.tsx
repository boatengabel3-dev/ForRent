import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth, homeFor } from '../../context/AuthContext'
import { AuthArt } from './Signup'
import { PageSkeleton } from '../../components/Common'

export default function AuthExtra({ mode }: { mode: string }) {
  const nav = useNavigate(); const { session, profile, loading, refreshProfile } = useAuth()
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)

  // OAuth / email-confirmation return: apply the role chosen before Google sign-up (one time, never admin), then redirect.
  useEffect(() => {
    if (mode !== 'callback' || loading) return
    if (!session) { const t = setTimeout(() => nav('/login', { replace: true }), 2500); return () => clearTimeout(t) }
    if (!profile) return
    ;(async () => {
      const chosen = localStorage.getItem('fie_role')
      if (chosen && !profile.role_locked && (chosen === 'tenant' || chosen === 'landlord')) { await supabase.rpc('choose_initial_role', { p_role: chosen }); await refreshProfile() }
      localStorage.removeItem('fie_role')
      nav(homeFor(chosen && !profile.role_locked ? (chosen as any) : profile.role), { replace: true })
    })()
  }, [mode, loading, session, profile?.id])

  if (mode === 'callback') return <PageSkeleton />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(''); setMsg('')
    if (mode === 'forgot') {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` })
      error ? setErr(error.message) : setMsg('If that email has an account, a reset link is on its way.')
    } else {
      if (pw.length < 8) { setErr('Use at least 8 characters.'); setBusy(false); return }
      const { error } = await supabase.auth.updateUser({ password: pw })
      if (error) setErr(error.message); else { setMsg('Password updated. Redirecting…'); setTimeout(() => nav(homeFor(profile?.role), { replace: true }), 1200) }
    }
    setBusy(false)
  }
  return (
    <div className="auth"><AuthArt title="We’ll get you back in." />
      <div className="auth-pane"><form className="auth-card glass" onSubmit={submit}>
        <h2>{mode === 'forgot' ? 'Forgot password' : 'Choose a new password'}</h2>
        {mode === 'forgot' ? <div className="field"><label htmlFor="fe">Email</label><input id="fe" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          : !session ? <p className="alert">Open this page from the link in your reset email.</p>
          : <div className="field"><label htmlFor="np">New password</label><input id="np" type="password" required minLength={8} className="input" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>}
        {err && <p className="alert bad" role="alert">{err}</p>}{msg && <p className="alert ok" role="status">{msg}</p>}
        <button className="btn btn-primary btn-block" disabled={busy || (mode === 'reset' && !session)}>{mode === 'forgot' ? 'Send reset link' : 'Update password'}</button>
        <p className="small center" style={{ marginTop: '1rem' }}><Link to="/login">Back to login</Link></p>
      </form></div></div>
  )
}

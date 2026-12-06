import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'framer-motion'
import { ArrowLeft, Lock, Mail } from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth, homeFor } from '../../context/AuthContext'
import { loginSchema } from '../../lib/validators'
import { MEDIA } from '../../lib/media'
import { Logo } from '../../components/Common'
import { GoogleButton } from './Signup'

export default function Login() {
  const nav = useNavigate()
  const loc = useLocation() as any
  const { profile } = useAuth()
  const [err, setErr] = useState<string>(() => (loc.state?.oauthError as string) || '')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) })

  useEffect(() => {
    if (profile) {
      const from = loc.state?.from as string | undefined
      const target =
        from && from.startsWith('/') && !from.startsWith('/admin')
          ? from
          : homeFor(profile.role)
      nav(target, { replace: true })
    }
  }, [profile, loc.state, nav])

  const onSubmit = async (v: z.infer<typeof loginSchema>) => {
    setErr('')
    if (!isConfigured) {
      setErr('Supabase authentication is not connected yet. An account is required to continue.')
      return
    }
    const { error } = await supabase.auth.signInWithPassword(v)
    if (error) {
      setErr(
        error.message.toLowerCase().includes('confirm')
          ? 'Please verify your email first. Check your inbox for the confirmation link.'
          : 'Incorrect email or password.'
      )
    }
  }

  return (
    <div className="auth-liquid-shell">
      <img
        src={MEDIA.authInterior}
        alt="Architectural modern residence interior in Ghana"
        className="auth-liquid-bg"
        referrerPolicy="no-referrer"
      />
      <div className="auth-liquid-scrim" aria-hidden="true" />

      <header className="auth-liquid-topbar">
        <Logo to="/" />
        <div className="row" style={{ gap: '.5rem' }}>
          <span className="nav-currency-pill">GH₵</span>
          <Link to="/signup" className="btn btn-gold btn-sm nav-cta">
            Sign Up
          </Link>
        </div>
      </header>

      <main className="auth-liquid-main">
        <div className="auth-liquid-hero-copy">
          <h1>Welcome Home</h1>
          <p>Your next home is waiting in Ghana</p>
        </div>

        <motion.div
          className="auth-liquid-card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className="row between" style={{ marginBottom: '.85rem' }}>
            <Link to="/" className="auth-back-link">
              <ArrowLeft size={15} />
              Back to Welcome
            </Link>
            <span className="small muted">Sign in</span>
          </div>

          {!isConfigured && (
            <p className="alert" style={{ marginBottom: '1rem' }}>
              Connect Supabase credentials in environment settings to sign in.
            </p>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="field">
              <label htmlFor="l-email">Email</label>
              <div className="lg-icon-input">
                <Mail size={16} aria-hidden="true" />
                <input
                  id="l-email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  className="input"
                  {...register('email')}
                />
              </div>
              {errors.email && <span className="error">{errors.email.message}</span>}
            </div>

            <div className="field">
              <label htmlFor="l-pw">Password</label>
              <div className="lg-icon-input">
                <Lock size={16} aria-hidden="true" />
                <input
                  id="l-pw"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="input"
                  {...register('password')}
                />
              </div>
              {errors.password && <span className="error">{errors.password.message}</span>}
            </div>

            {err && (
              <p className="alert bad" role="alert">
                {err}
              </p>
            )}

            <button className="btn btn-gold btn-block" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in…' : 'Sign In'}
            </button>

            <p className="small center" style={{ marginTop: '.85rem', marginBottom: 0 }}>
              <Link to="/forgot-password" style={{ color: 'rgba(247,246,241,0.78)' }}>
                Forgot Password?
              </Link>
            </p>
          </form>
        </motion.div>

        <div className="auth-liquid-alt-row">
          <div className="divider-or" style={{ margin: '.25rem 0' }}>
            or
          </div>
          <GoogleButton redirectTo={loc.state?.from} />
          <p className="small center" style={{ margin: '.25rem 0 0', color: 'rgba(247,246,241,0.82)' }}>
            New to ForRent?{' '}
            <Link to="/signup" style={{ color: '#E5BA58', fontWeight: 700 }}>
              Sign Up
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}

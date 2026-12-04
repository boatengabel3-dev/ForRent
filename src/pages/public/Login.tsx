import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft } from 'lucide-react'
import { isConfigured, supabase } from '../../lib/supabase'
import { useAuth, homeFor } from '../../context/AuthContext'
import { loginSchema } from '../../lib/validators'
import { AuthArt, GoogleButton } from './Signup'
import { Logo } from '../../components/Common'
import { GyeNyameCrest } from '../../components/PaymentBrandMarks'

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
    <div className="auth">
      <AuthArt title="Welcome back to your next chapter." />
      <div className="auth-pane">
        <div className="auth-card glass">
          <div className="row between" style={{ marginBottom: '1rem' }}>
            <Link to="/" className="auth-back-link">
              <ArrowLeft size={15} />
              Back to Welcome
            </Link>
            <div className="hide-d">
              <Logo to="/home" />
            </div>
          </div>

          <div className="login-brand-head">
            <div>
              <span className="login-brand-kicker">ForRent Ghana</span>
              <h2 style={{ fontSize: '2rem', margin: 0 }}>Log in</h2>
            </div>
            <GyeNyameCrest size={54} tone="gold" />
          </div>
          {!isConfigured && (
            <p className="alert" style={{ marginBottom: '1rem' }}>
              Connect Supabase credentials in environment settings to sign in or register your
              account.
            </p>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="field">
              <label htmlFor="l-email">Email</label>
              <input
                id="l-email"
                type="email"
                autoComplete="email"
                className="input"
                {...register('email')}
              />
              {errors.email && <span className="error">{errors.email.message}</span>}
            </div>
            <div className="field">
              <label htmlFor="l-pw">Password</label>
              <input
                id="l-pw"
                type="password"
                autoComplete="current-password"
                className="input"
                {...register('password')}
              />
              {errors.password && <span className="error">{errors.password.message}</span>}
            </div>
            {err && (
              <p className="alert bad" role="alert">
                {err}
              </p>
            )}
            <button className="btn btn-primary btn-block" disabled={isSubmitting}>
              {isSubmitting ? 'Logging in…' : 'Log in'}
            </button>
          </form>

          <p className="small" style={{ marginTop: '.8rem' }}>
            <Link to="/forgot-password">Forgot password?</Link>
          </p>

          <div className="divider-or">or</div>
          <GoogleButton redirectTo={loc.state?.from} />

          <p className="small center" style={{ marginTop: '1rem' }}>
            New to ForRent? <Link to="/signup">Create an account</Link>
          </p>
        </div>
      </div>
    </div>
  )
}

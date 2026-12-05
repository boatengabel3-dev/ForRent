import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Check, CheckCircle2, Copy, HelpCircle, Mail, Wallet } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { contactSchema } from '../../lib/validators'
import { useToast } from '../../lib/toast'
import { useSettings } from '../../lib/hooks'

const TOPICS = [
  'Payment or Access Pass inquiry',
  'Property listing question',
  'Report a concern or fraud',
  'Landlord verification help',
  'Account or technical support',
]

export default function Contact() {
  const { profile } = useAuth()
  const toast = useToast()
  const s = useSettings()
  const [sent, setSent] = useState(false)
  const [copied, setCopied] = useState(false)
  const supportEmail = String(s.data?.support_email ?? 'support@forrent.gh')

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof contactSchema>>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      name: profile?.full_name || '',
      email: profile?.email || '',
      subject: '',
      message: '',
    },
  })

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(supportEmail)
      setCopied(true)
      toast('Support email copied.', 'ok')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast(supportEmail)
    }
  }

  const onSubmit = async (v: z.infer<typeof contactSchema>) => {
    const { error } = await supabase.from('contact_messages').insert(v)
    if (error) return toast('Could not send your message. Please try again.', 'bad')
    toast('Message sent. We will reply by email.', 'ok')
    setSent(true)
    reset({ name: profile?.full_name || '', email: profile?.email || '', subject: '', message: '' })
  }

  return (
    <div className="container section">
      <nav className="crumb-bar" aria-label="Breadcrumb">
        <Link to="/home">Home</Link>
        <span aria-hidden="true">/</span>
        <Link to="/explore">Explore</Link>
        <span aria-hidden="true">/</span>
        <span>Contact Support</span>
      </nav>

      <div className="contact-layout">
        <div className="stack">
          <div>
            <h1 style={{ fontSize: 'clamp(2rem, 4.2vw, 2.9rem)', marginBottom: '.4rem' }}>
              Contact support
            </h1>
            <p className="muted" style={{ maxWidth: '46ch', margin: 0 }}>
              Have questions about a Paystack payment, property listing, or your account? Send us a
              note and our Ghana support team will reply directly to your email.
            </p>
          </div>

          <div className="card flat stack" style={{ gap: '.85rem' }}>
            <div className="row between" style={{ gap: '.75rem' }}>
              <div className="row" style={{ gap: '.65rem' }}>
                <span className="home-quick-icon" aria-hidden="true">
                  <Mail size={18} />
                </span>
                <div>
                  <strong style={{ display: 'block' }}>Direct email</strong>
                  <a href={`mailto:${supportEmail}`} className="small">
                    {supportEmail}
                  </a>
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={copyEmail}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Support hours: Monday – Saturday · 8:00 AM – 6:00 PM GMT.
            </p>
          </div>

          <div className="card flat stack" style={{ gap: '.65rem' }}>
            <strong style={{ fontSize: '.95rem' }}>Quick self-service</strong>
            <div className="contact-quick-links">
              <Link to="/payments" className="contact-qlink">
                <Wallet size={16} />
                <div>
                  <strong>Check payment status</strong>
                  <span className="small muted">Verify Paystack references & receipts</span>
                </div>
              </Link>
              <Link to="/faq" className="contact-qlink">
                <HelpCircle size={16} />
                <div>
                  <strong>Read FAQs</strong>
                  <span className="small muted">Answers on fees, MoMo & verification</span>
                </div>
              </Link>
            </div>
          </div>
        </div>

        <div className="card">
          {sent ? (
            <div className="stack" style={{ paddingBlock: '1rem' }}>
              <div className="row" style={{ gap: '.65rem', color: 'var(--ok)' }}>
                <CheckCircle2 size={24} />
                <h2 style={{ margin: 0, fontSize: '1.45rem' }}>Message sent</h2>
              </div>
              <p className="muted" style={{ margin: 0 }}>
                Thank you for reaching out. Our team has received your note and will respond by email
                shortly.
              </p>
              <div className="row" style={{ marginTop: '.5rem' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setSent(false)}>
                  Send another message
                </button>
                <Link to="/explore" className="btn btn-ghost btn-sm">
                  Explore properties
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <h2 style={{ fontSize: '1.4rem', marginBottom: '1rem' }}>Send us a message</h2>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="c-name">Your name</label>
                  <input id="c-name" className="input" {...register('name')} />
                  {errors.name && <span className="error">{errors.name.message}</span>}
                </div>
                <div className="field">
                  <label htmlFor="c-email">Email</label>
                  <input id="c-email" type="email" className="input" {...register('email')} />
                  {errors.email && <span className="error">{errors.email.message}</span>}
                </div>
              </div>

              <div className="field">
                <label htmlFor="c-topic">Topic</label>
                <select
                  id="c-topic"
                  className="input"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) setValue('subject', e.target.value)
                  }}
                >
                  <option value="">Choose a topic or write your own subject…</option>
                  {TOPICS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="c-sub">Subject</label>
                <input
                  id="c-sub"
                  className="input"
                  placeholder="How can we help?"
                  {...register('subject')}
                />
              </div>

              <div className="field">
                <label htmlFor="c-msg">Message</label>
                <textarea
                  id="c-msg"
                  className="input"
                  placeholder="Share any listing title, payment reference, or question…"
                  {...register('message')}
                />
                {errors.message && <span className="error">{errors.message.message}</span>}
              </div>

              <button className="btn btn-primary btn-block" disabled={isSubmitting}>
                {isSubmitting ? 'Sending…' : 'Send message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

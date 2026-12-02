import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '../../lib/supabase'
import { contactSchema } from '../../lib/validators'
import { useToast } from '../../lib/toast'
import { useSettings } from '../../lib/hooks'

export default function Contact() {
  const toast = useToast(); const s = useSettings()
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<z.infer<typeof contactSchema>>({ resolver: zodResolver(contactSchema) })
  const onSubmit = async (v: z.infer<typeof contactSchema>) => {
    const { error } = await supabase.from('contact_messages').insert(v)
    if (error) return toast('Could not send your message. Please try again.', 'bad')
    toast('Message sent. We will reply by email.', 'ok'); reset()
  }
  return (
    <div className="container section"><div className="grid g2" style={{ alignItems: 'start' }}>
      <div><h1 style={{ fontSize: 'clamp(2rem,4.5vw,3rem)' }}>Contact us</h1><p className="muted">Questions about a payment, a listing or your account? Send us a note.</p>
        <p>Email: <a href={`mailto:${s.data?.support_email ?? ''}`}>{String(s.data?.support_email ?? 'support@example.com')}</a></p></div>
      <form className="card" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="field"><label htmlFor="c-name">Your name</label><input id="c-name" className="input" {...register('name')} />{errors.name && <span className="error">{errors.name.message}</span>}</div>
        <div className="field"><label htmlFor="c-email">Email</label><input id="c-email" type="email" className="input" {...register('email')} />{errors.email && <span className="error">{errors.email.message}</span>}</div>
        <div className="field"><label htmlFor="c-sub">Subject</label><input id="c-sub" className="input" {...register('subject')} /></div>
        <div className="field"><label htmlFor="c-msg">Message</label><textarea id="c-msg" className="input" {...register('message')} />{errors.message && <span className="error">{errors.message.message}</span>}</div>
        <button className="btn btn-primary btn-block" disabled={isSubmitting}>{isSubmitting ? 'Sending…' : 'Send message'}</button>
      </form>
    </div></div>
  )
}

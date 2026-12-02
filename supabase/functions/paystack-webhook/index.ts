import { adminClient, json, corsHeaders } from '../_shared/common.ts'
import { settle } from '../_shared/settle.ts'

const encoder = new TextEncoder()

async function hmacSha512Hex(secret: string, payload: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')
  if (!secret) return json({ error: 'Not configured' }, 500)

  // 1. Signature over the RAW body, compared in constant time.
  const raw = await req.text()
  const signature = req.headers.get('x-paystack-signature') ?? ''
  const expected = await hmacSha512Hex(secret, raw)
  if (!timingSafeEqual(signature.toLowerCase(), expected)) return json({ error: 'Invalid signature' }, 401)

  let event: any
  try { event = JSON.parse(raw) } catch { return json({ error: 'Bad JSON' }, 400) }

  const db = adminClient()
  const reference: string | undefined = event?.data?.transaction_reference ?? event?.data?.reference
  const type: string = event?.event ?? 'unknown'

  // 2. Only successful charges and refund updates are handled; everything else is acknowledged.
  const supported = ['charge.success', 'refund.processed', 'refund.failed', 'refund.pending']
  if (!supported.includes(type) || !reference) return json({ received: true, ignored: true })

  // 3. Duplicate-delivery protection (unique key on event type + id/reference).
  const eventKey = `${type}:${event.data.id ?? reference}`
  const { error: dupErr } = await db.from('paystack_events').insert({ event_key: eventKey, event_type: type, reference })
  if (dupErr) {
    // Unique violation = already received. Safe to acknowledge (settlement itself is also idempotent).
    if ((dupErr as any).code === '23505') return json({ received: true, duplicate: true })
    await db.from('payment_errors').insert({ reference, stage: 'webhook', message: dupErr.message })
    return json({ error: 'Could not record event' }, 500)
  }

  try {
    if (type === 'charge.success') {
      const out = await settle(reference)
      if (out.result === 'gateway_error' || out.result === 'error') throw new Error(`settle: ${out.result}`)
    } else {
      const refundStatus = type === 'refund.processed' ? 'refunded' : type === 'refund.failed' ? 'failed' : 'processing'
      const patch: Record<string, string> = { refund_status: refundStatus }
      if (refundStatus === 'refunded') patch.status = 'refunded'
      await db.from('payments').update(patch).eq('reference', reference)
    }
    await db.from('paystack_events').update({ status: 'processed', processed_at: new Date().toISOString() }).eq('event_key', eventKey)
    return json({ received: true })
  } catch (e) {
    // Remove the dedupe row so Paystack's retry can run again, and log the failure.
    await db.from('paystack_events').delete().eq('event_key', eventKey)
    await db.from('payment_errors').insert({ reference, stage: 'webhook', message: String((e as Error).message ?? e) })
    return json({ error: 'Processing failed' }, 500)
  }
})

import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { Router, type Request } from 'express'
import { checkRateLimit, getCallerFromRequest } from './auth'

export const paystackRouter = Router()

const ALLOWED_CHANNELS = new Set(['card', 'mobile_money'])

function getServerPaystackKey(): string {
  return (process.env.PAYSTACK_SECRET_KEY || '').trim()
}

function getSupabaseAdminClient() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim()
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!url || !serviceKey) return null
  return createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function callPaystack(path: string, init: RequestInit = {}) {
  const key = getServerPaystackKey()
  return fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  })
}

function resolveCallbackBase(req: Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/$/, '')
  if (configured) return configured
  const origin = req.get('origin')?.trim()
  if (origin) {
    try {
      const u = new URL(origin)
      if (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
        return u.origin
      }
    } catch {
      // ignore invalid origin
    }
  }
  const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0]?.trim()
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0]?.trim()
  return host ? `${proto}://${host}` : ''
}

async function settleReferenceWithPaystack(
  db: NonNullable<ReturnType<typeof getSupabaseAdminClient>>,
  reference: string,
): Promise<{ result: string; status?: string }> {
  const res = await callPaystack(`/transaction/verify/${encodeURIComponent(reference)}`)
  const body = (await res.json().catch(() => null)) as any
  if (!res.ok || !body?.status || !body.data) {
    await db.from('payment_errors').insert({
      reference,
      stage: 'verify',
      message: body?.message ?? `Paystack HTTP ${res.status}`,
    })
    return { result: 'gateway_error' }
  }

  const d = body.data
  const status =
    d.status === 'success'
      ? 'success'
      : d.status === 'abandoned'
        ? 'abandoned'
        : d.status === 'failed' || d.status === 'reversed'
          ? 'failed'
          : 'pending'

  if (status === 'pending') return { result: 'pending', status: d.status }

  const { data, error } = await db.rpc('apply_payment_result', {
    p_reference: reference,
    p_status: status,
    p_paystack_ref: d.id ? String(d.id) : d.reference ?? null,
    p_amount: d.amount,
    p_currency: d.currency,
    p_meta_user: d.metadata?.user_id ?? null,
    p_gateway: d.gateway_response ?? null,
  })
  if (error) {
    await db.from('payment_errors').insert({
      reference,
      stage: 'apply',
      message: error.message,
    })
    return { result: 'error' }
  }
  return { result: String(data), status }
}

paystackRouter.post('/initialize', async (req, res) => {
  if (!checkRateLimit(req.ip || 'unknown', 20)) {
    return res.status(429).json({ error: 'Too many payment attempts. Please wait a while and try again.' })
  }

  const paystackKey = getServerPaystackKey()
  const db = getSupabaseAdminClient()
  if (!paystackKey || !db) {
    return res.status(503).json({
      code: 'EDGE_AND_SERVER_UNAVAILABLE',
      error:
        'Payment gateway fallback requires PAYSTACK_SECRET_KEY and SUPABASE_SERVICE_ROLE_KEY on the server, or deploy the Supabase Edge Function "initialize-payment".',
    })
  }

  const caller = await getCallerFromRequest(req)
  if (!caller) {
    return res.status(401).json({ error: 'Please sign in again to continue with payment.' })
  }

  const type = req.body?.payment_type
  if (type !== 'tenant_subscription' && type !== 'property_listing') {
    return res.status(400).json({ error: 'Invalid payment type' })
  }

  const requestedChannels = Array.isArray(req.body?.channels)
    ? req.body.channels.filter((c: unknown): c is string => typeof c === 'string' && ALLOWED_CHANNELS.has(c))
    : []
  const channels = requestedChannels.length > 0 ? requestedChannels : ['card', 'mobile_money']

  const { data: profile } = await db
    .from('profiles')
    .select('id, role, account_status, email')
    .eq('id', caller.id)
    .maybeSingle()

  if (!profile || profile.account_status !== 'active') {
    return res.status(403).json({ error: 'Account is not active' })
  }

  const since = new Date(Date.now() - 3600_000).toISOString()
  const { count } = await db
    .from('payments')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', caller.id)
    .gte('created_at', since)
  if ((count ?? 0) >= 10) {
    return res.status(429).json({ error: 'Too many payment attempts. Please wait a while and try again.' })
  }

  const { data: settings } = await db
    .from('platform_settings')
    .select('setting_key, setting_value')
    .in('setting_key', ['tenant_fee_pesewas', 'landlord_fee_pesewas'])

  const setting = (key: string, fallback: number) =>
    Number(settings?.find((s) => s.setting_key === key)?.setting_value ?? fallback)

  let amount = 0
  let propertyId: string | null = null

  if (type === 'tenant_subscription') {
    if (!['tenant', 'landlord'].includes(profile.role)) {
      return res.status(403).json({ error: 'Administrators already have full access' })
    }
    amount = setting('tenant_fee_pesewas', 10000)
  } else {
    if (profile.role !== 'landlord') {
      return res.status(403).json({ error: 'Only landlords can pay listing fees' })
    }
    propertyId = typeof req.body?.property_id === 'string' ? req.body.property_id.trim() : ''
    if (!propertyId) {
      return res.status(400).json({ error: 'property_id is required' })
    }
    const { data: prop } = await db
      .from('properties')
      .select('id, landlord_id, listing_status, listing_paid')
      .eq('id', propertyId)
      .maybeSingle()
    if (!prop || prop.landlord_id !== caller.id) {
      return res.status(403).json({ error: 'Property not found' })
    }
    if (prop.listing_paid || !['draft', 'awaiting_payment', 'expired'].includes(prop.listing_status)) {
      return res.status(409).json({ error: 'This property does not need a payment' })
    }
    amount = setting('landlord_fee_pesewas', 20000)
  }

  if (!Number.isInteger(amount) || amount <= 0) {
    return res.status(500).json({ error: 'Pricing is misconfigured' })
  }

  const reference = `FR-${type === 'tenant_subscription' ? 'T' : 'L'}-${crypto
    .randomUUID()
    .replaceAll('-', '')
    .slice(0, 20)
    .toUpperCase()}`

  const { error: insErr } = await db.from('payments').insert({
    user_id: caller.id,
    property_id: propertyId,
    payment_type: type,
    amount,
    currency: 'GHS',
    reference,
    status: 'pending',
  })
  if (insErr) {
    return res.status(500).json({ error: 'Could not create payment record' })
  }

  const baseUrl = resolveCallbackBase(req)
  const payload: Record<string, unknown> = {
    email: profile.email || caller.email,
    amount,
    currency: 'GHS',
    reference,
    channels,
    metadata: { user_id: caller.id, payment_type: type, property_id: propertyId },
  }
  if (baseUrl) {
    payload.callback_url = `${baseUrl}/payment/callback`
  }

  const psRes = await callPaystack('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const psBody = (await psRes.json().catch(() => null)) as any
  if (!psRes.ok || !psBody?.status || !psBody.data?.authorization_url) {
    await db
      .from('payments')
      .update({ status: 'failed', gateway_response: psBody?.message ?? 'initialize failed' })
      .eq('reference', reference)
    await db.from('payment_errors').insert({
      reference,
      stage: 'initialize',
      message: psBody?.message ?? `HTTP ${psRes.status}`,
    })
    return res.status(502).json({ error: 'Could not start Paystack checkout. Please try again.' })
  }

  return res.json({
    authorization_url: psBody.data.authorization_url,
    access_code: psBody.data.access_code,
    reference,
    amount,
    currency: 'GHS',
  })
})

paystackRouter.post('/verify', async (req, res) => {
  const paystackKey = getServerPaystackKey()
  const db = getSupabaseAdminClient()
  if (!paystackKey || !db) {
    return res.status(503).json({
      code: 'EDGE_AND_SERVER_UNAVAILABLE',
      error:
        'Payment verification fallback requires PAYSTACK_SECRET_KEY and SUPABASE_SERVICE_ROLE_KEY on the server, or deploy the Supabase Edge Function "verify-payment".',
    })
  }

  const caller = await getCallerFromRequest(req)
  if (!caller) {
    return res.status(401).json({ error: 'Please sign in again to verify payment.' })
  }

  const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim() : ''
  if (!reference) {
    return res.status(400).json({ error: 'reference is required' })
  }

  const { data: pay } = await db
    .from('payments')
    .select('user_id, payment_type, property_id')
    .eq('reference', reference)
    .maybeSingle()

  if (!pay || pay.user_id !== caller.id) {
    return res.status(404).json({ error: 'Payment not found' })
  }

  const out = await settleReferenceWithPaystack(db, reference)
  const { data: fresh } = await db
    .from('payments')
    .select('status, payment_type, property_id')
    .eq('reference', reference)
    .maybeSingle()

  return res.json({
    result: out.result,
    status: fresh?.status,
    payment_type: fresh?.payment_type,
    property_id: fresh?.property_id,
  })
})

paystackRouter.post('/webhook', async (req: Request & { rawBody?: Buffer }, res) => {
  const secret = getServerPaystackKey()
  const db = getSupabaseAdminClient()
  if (!secret || !db) {
    return res.status(500).json({ error: 'Webhook not configured on server' })
  }

  const raw = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body ?? {})
  const signature = (req.get('x-paystack-signature') || '').trim().toLowerCase()
  const expected = crypto.createHmac('sha512', secret).update(raw).digest('hex').toLowerCase()

  const sigBuf = Buffer.from(signature, 'utf8')
  const expBuf = Buffer.from(expected, 'utf8')
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return res.status(401).json({ error: 'Invalid signature' })
  }

  const event = req.body as any
  const reference: string | undefined = event?.data?.transaction_reference ?? event?.data?.reference
  const type: string = event?.event ?? 'unknown'
  const supported = ['charge.success', 'refund.processed', 'refund.failed', 'refund.pending']
  if (!supported.includes(type) || !reference) {
    return res.json({ received: true, ignored: true })
  }

  const eventKey = `${type}:${event?.data?.id ?? reference}`
  const { error: dupErr } = await db
    .from('paystack_events')
    .insert({ event_key: eventKey, event_type: type, reference })
  if (dupErr) {
    if ((dupErr as any).code === '23505') return res.json({ received: true, duplicate: true })
    await db.from('payment_errors').insert({ reference, stage: 'webhook', message: dupErr.message })
    return res.status(500).json({ error: 'Could not record event' })
  }

  try {
    if (type === 'charge.success') {
      const out = await settleReferenceWithPaystack(db, reference)
      if (out.result === 'gateway_error' || out.result === 'error') {
        throw new Error(`settle: ${out.result}`)
      }
    } else {
      const refundStatus =
        type === 'refund.processed' ? 'refunded' : type === 'refund.failed' ? 'failed' : 'processing'
      const patch: Record<string, string> = { refund_status: refundStatus }
      if (refundStatus === 'refunded') patch.status = 'refunded'
      await db.from('payments').update(patch).eq('reference', reference)
    }

    await db
      .from('paystack_events')
      .update({ status: 'processed', processed_at: new Date().toISOString() })
      .eq('event_key', eventKey)

    return res.json({ received: true })
  } catch (err: any) {
    await db.from('paystack_events').delete().eq('event_key', eventKey)
    await db
      .from('payment_errors')
      .insert({ reference, stage: 'webhook', message: String(err?.message ?? err) })
    return res.status(500).json({ error: 'Processing failed' })
  }
})

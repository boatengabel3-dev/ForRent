import { adminClient, HttpError, json, paystack, requireUser, serve } from '../_shared/common.ts'

const ALLOWED_CHANNELS = new Set(['card', 'mobile_money'])

function resolveCallbackBase(req: Request): string {
  const configured = (Deno.env.get('APP_URL') ?? '').trim().replace(/\/$/, '')
  if (configured) return configured
  const origin = req.headers.get('origin')?.trim()
  if (origin) {
    try {
      const u = new URL(origin)
      if (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
        return u.origin
      }
    } catch {
      // ignore invalid origin header
    }
  }
  return ''
}

// Body: { payment_type: 'tenant_subscription' | 'property_listing', property_id?: string, channels?: string[] }
// The amount is NEVER read from the request. It is computed here from platform_settings.
serve(async (req) => {
  const user = await requireUser(req)
  const body = await req.json().catch(() => ({}))
  const type = body.payment_type as string
  if (!['tenant_subscription', 'property_listing'].includes(type)) throw new HttpError(400, 'Invalid payment type')

  const requestedChannels = Array.isArray(body.channels)
    ? body.channels.filter((c: unknown): c is string => typeof c === 'string' && ALLOWED_CHANNELS.has(c))
    : []
  const channels = requestedChannels.length > 0 ? requestedChannels : ['card', 'mobile_money']

  const db = adminClient()
  const { data: profile } = await db.from('profiles').select('id, role, account_status, email').eq('id', user.id).single()
  if (!profile || profile.account_status !== 'active') throw new HttpError(403, 'Account is not active')

  // Rate limit: at most 10 payments initialised per hour per user.
  const since = new Date(Date.now() - 3600_000).toISOString()
  const { count } = await db.from('payments').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since)
  if ((count ?? 0) >= 10) throw new HttpError(429, 'Too many payment attempts. Please wait a while and try again.')

  const { data: settings } = await db.from('platform_settings').select('setting_key, setting_value').in('setting_key', ['tenant_fee_pesewas', 'landlord_fee_pesewas'])
  const setting = (k: string, d: number) => Number(settings?.find((s) => s.setting_key === k)?.setting_value ?? d)

  let amount: number
  let propertyId: string | null = null
  if (type === 'tenant_subscription') {
    if (!['tenant', 'landlord'].includes(profile.role)) throw new HttpError(403, 'Administrators already have full access')
    amount = setting('tenant_fee_pesewas', 10000)
  } else {
    if (profile.role !== 'landlord') throw new HttpError(403, 'Only landlords can pay listing fees')
    propertyId = body.property_id
    if (!propertyId) throw new HttpError(400, 'property_id is required')
    const { data: prop } = await db.from('properties').select('id, landlord_id, listing_status, listing_paid').eq('id', propertyId).single()
    if (!prop || prop.landlord_id !== user.id) throw new HttpError(403, 'Property not found')
    if (prop.listing_paid || !['draft', 'awaiting_payment', 'expired'].includes(prop.listing_status)) throw new HttpError(409, 'This property does not need a payment')
    amount = setting('landlord_fee_pesewas', 20000)
  }
  if (!Number.isInteger(amount) || amount <= 0) throw new HttpError(500, 'Pricing is misconfigured')

  const reference = `FR-${type === 'tenant_subscription' ? 'T' : 'L'}-${crypto.randomUUID().replaceAll('-', '').slice(0, 20).toUpperCase()}`
  const { error: insErr } = await db.from('payments').insert({
    user_id: user.id, property_id: propertyId, payment_type: type, amount, currency: 'GHS', reference, status: 'pending',
  })
  if (insErr) throw new HttpError(500, 'Could not create payment record')

  const baseUrl = resolveCallbackBase(req)
  const payload: Record<string, unknown> = {
    email: profile.email,
    amount,
    currency: 'GHS',
    reference,
    channels,
    metadata: { user_id: user.id, payment_type: type, property_id: propertyId },
  }
  if (baseUrl) {
    payload.callback_url = `${baseUrl}/payment/callback`
  }

  const res = await paystack('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const out = await res.json().catch(() => null)
  if (!res.ok || !out?.status || !out?.data?.authorization_url) {
    await db.from('payments').update({ status: 'failed', gateway_response: out?.message ?? 'initialize failed' }).eq('reference', reference)
    await db.from('payment_errors').insert({ reference, stage: 'initialize', message: out?.message ?? `HTTP ${res.status}` })
    throw new HttpError(502, out?.message || 'Could not start checkout. Please try again.')
  }
  return json({
    authorization_url: out.data.authorization_url,
    access_code: out.data.access_code ?? undefined,
    reference,
    amount,
    currency: 'GHS',
  })
})

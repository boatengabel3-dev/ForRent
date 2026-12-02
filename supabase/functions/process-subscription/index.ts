import { adminClient, HttpError, json, requireUser, serve } from '../_shared/common.ts'
import { settle } from '../_shared/settle.ts'

// Type-specific entry point for tenant search-access payments (re-checks ownership and type, then settles).
serve(async (req) => {
  const user = await requireUser(req)
  const { reference } = await req.json().catch(() => ({}))
  const { data: pay } = await adminClient().from('payments').select('user_id, payment_type').eq('reference', String(reference)).maybeSingle()
  if (!pay || pay.user_id !== user.id || pay.payment_type !== 'tenant_subscription') throw new HttpError(404, 'Subscription payment not found')
  const out = await settle(reference)
  const { data: sub } = await adminClient().from('tenant_subscriptions').select('starts_at, expires_at').eq('tenant_id', user.id).order('expires_at', { ascending: false }).limit(1).maybeSingle()
  return json({ result: out.result, subscription: sub })
})

import { adminClient, HttpError, json, requireUser, serve } from '../_shared/common.ts'
import { settle } from '../_shared/settle.ts'

// Type-specific entry point for landlord listing-fee payments.
serve(async (req) => {
  const user = await requireUser(req)
  const { reference } = await req.json().catch(() => ({}))
  const db = adminClient()
  const { data: pay } = await db.from('payments').select('user_id, payment_type, property_id').eq('reference', String(reference)).maybeSingle()
  if (!pay || pay.user_id !== user.id || pay.payment_type !== 'property_listing') throw new HttpError(404, 'Listing payment not found')
  const out = await settle(reference)
  const { data: prop } = await db.from('properties').select('id, listing_status').eq('id', pay.property_id).maybeSingle()
  return json({ result: out.result, property: prop })
})

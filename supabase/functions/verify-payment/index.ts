import { adminClient, HttpError, json, requireUser, serve } from '../_shared/common.ts'
import { settle } from '../_shared/settle.ts'

// Body: { reference }. Called from the /payment/callback page after Paystack redirects back.
serve(async (req) => {
  const user = await requireUser(req)
  const { reference } = await req.json().catch(() => ({}))
  if (!reference || typeof reference !== 'string') throw new HttpError(400, 'reference is required')

  const db = adminClient()
  const { data: pay } = await db.from('payments').select('user_id, payment_type, property_id').eq('reference', reference).maybeSingle()
  if (!pay || pay.user_id !== user.id) throw new HttpError(404, 'Payment not found')

  const out = await settle(reference)
  const { data: fresh } = await db.from('payments').select('status, payment_type, property_id').eq('reference', reference).single()
  return json({ result: out.result, status: fresh?.status, payment_type: fresh?.payment_type, property_id: fresh?.property_id })
})

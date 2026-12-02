import { adminClient, paystack } from './common.ts'

export type SettleResult = { result: string; status?: string }

/**
 * Verifies a transaction DIRECTLY with Paystack (never trusting the browser or the webhook body),
 * then applies it through the row-locked SQL function public.apply_payment_result, which:
 *  - checks reference, amount, currency and intended user
 *  - is idempotent (a second call returns 'already_processed')
 *  - activates the subscription / moves the listing to pending approval.
 */
export async function settle(reference: string): Promise<SettleResult> {
  const db = adminClient()
  const res = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`)
  const body = await res.json().catch(() => null)
  if (!res.ok || !body?.status || !body.data) {
    await db.from('payment_errors').insert({ reference, stage: 'verify', message: body?.message ?? `Paystack HTTP ${res.status}` })
    return { result: 'gateway_error' }
  }
  const d = body.data
  const status = d.status === 'success' ? 'success'
    : d.status === 'abandoned' ? 'abandoned'
    : (d.status === 'failed' || d.status === 'reversed') ? 'failed'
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
    await db.from('payment_errors').insert({ reference, stage: 'apply', message: error.message })
    return { result: 'error' }
  }
  return { result: data as string, status }
}

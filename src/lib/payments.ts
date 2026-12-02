import { supabase } from './supabase'

/** Calls the initialize-payment Edge Function. The amount is decided on the server; we only say WHAT is being bought. */
export async function startCheckout(payment_type: 'tenant_subscription' | 'property_listing', property_id?: string) {
  const { data, error } = await supabase.functions.invoke('initialize-payment', { body: { payment_type, property_id } })
  if (error) {
    let msg = error.message
    try { const j = await (error as any).context?.json?.(); if (j?.error) msg = j.error } catch { /* ignore */ }
    throw new Error(msg)
  }
  if (!data?.authorization_url) throw new Error('Could not start checkout')
  window.location.href = data.authorization_url as string
}

import PaystackPop from '@paystack/inline-js'
import { supabase } from './supabase'

export type PaymentChannel = 'card' | 'mobile_money'
export type PaymentType = 'tenant_subscription' | 'property_listing'

export interface InitializedPayment {
  authorization_url: string
  access_code?: string
  reference: string
  amount: number
  currency: string
}

export interface VerifiedPaymentResult {
  result: string
  status?: string
  payment_type?: string
  property_id?: string
}

async function extractEdgeError(error: unknown): Promise<string> {
  let msg = error instanceof Error ? error.message : 'Something went wrong'
  try {
    const j = await (error as any)?.context?.json?.()
    if (j?.error) msg = j.error
  } catch {
    // ignore JSON parse failure
  }
  return msg
}

/**
 * Calls the initialize-payment Edge Function.
 * Amount is strictly computed on the server from platform_settings.
 */
export async function initPaymentSession(
  payment_type: PaymentType,
  options?: { property_id?: string; channels?: PaymentChannel[] },
): Promise<InitializedPayment> {
  const { data, error } = await supabase.functions.invoke('initialize-payment', {
    body: {
      payment_type,
      property_id: options?.property_id,
      channels: options?.channels,
    },
  })
  if (error) {
    throw new Error(await extractEdgeError(error))
  }
  if (!data?.authorization_url || !data?.reference) {
    throw new Error('Could not start Paystack checkout')
  }
  return data as InitializedPayment
}

/** Calls verify-payment Edge Function to verify directly with Paystack and apply SQL settlement. */
export async function verifyPaystackReference(reference: string): Promise<VerifiedPaymentResult> {
  const { data, error } = await supabase.functions.invoke('verify-payment', {
    body: { reference },
  })
  if (error) {
    throw new Error(await extractEdgeError(error))
  }
  return data as VerifiedPaymentResult
}

/** Opens the Paystack Inline modal using a server-initialized access_code. */
export function openPaystackInline(
  accessCode: string,
  callbacks: {
    onSuccess: (reference: string) => void
    onCancel: () => void
    onError: (message: string) => void
  },
) {
  const popup = new PaystackPop()
  popup.resumeTransaction(accessCode, {
    onSuccess: (tx) => {
      callbacks.onSuccess(tx.reference)
    },
    onCancel: () => {
      callbacks.onCancel()
    },
    onError: (err) => {
      callbacks.onError(err?.message || 'Paystack checkout encountered an error.')
    },
  })
}

/** Standard checkout helper used by listing fee buttons (prefers inline popup if access_code is returned, else redirects). */
export async function startCheckout(
  payment_type: PaymentType,
  property_id?: string,
  options?: { channels?: PaymentChannel[]; onVerified?: () => void },
): Promise<void> {
  const init = await initPaymentSession(payment_type, {
    property_id,
    channels: options?.channels,
  })

  if (init.access_code) {
    await new Promise<void>((resolve, reject) => {
      openPaystackInline(init.access_code!, {
        onSuccess: async (ref) => {
          try {
            await verifyPaystackReference(ref || init.reference)
            options?.onVerified?.()
            resolve()
          } catch (e) {
            reject(e)
          }
        },
        onCancel: () => {
          resolve()
        },
        onError: (msg) => {
          reject(new Error(msg))
        },
      })
    })
    return
  }

  window.location.href = init.authorization_url
}

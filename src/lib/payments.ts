import { isConfigured, supabase } from './supabase'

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

function isEdgeTransportFailure(error: unknown): boolean {
  const name = typeof (error as any)?.name === 'string' ? (error as any).name : ''
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error ?? '').toLowerCase()
  const status = Number((error as any)?.context?.status ?? 0)
  return (
    name === 'FunctionsFetchError' ||
    msg.includes('failed to send a request to the edge function') ||
    msg.includes('failed to fetch') ||
    status === 404 ||
    status === 502 ||
    status === 504
  )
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

async function callServerPaystack<T>(endpoint: '/api/paystack/initialize' | '/api/paystack/verify', body: object): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
  const json = (await res.json().catch(() => null)) as any
  if (!res.ok) {
    if (
      res.status === 405 ||
      res.status === 404 ||
      (res.status === 503 && json?.code === 'EDGE_AND_SERVER_UNAVAILABLE')
    ) {
      throw new Error(
        'Paystack checkout is not configured yet. Deploy the Supabase Edge Functions (initialize-payment & verify-payment) with PAYSTACK_SECRET_KEY in Supabase Secrets, or run the Node server with PAYSTACK_SECRET_KEY and SUPABASE_SERVICE_ROLE_KEY set.',
      )
    }
    throw new Error(json?.error || `Payment request failed (${res.status})`)
  }
  return json as T
}

/**
 * Calls the initialize-payment Edge Function (with authenticated Express fallback if Edge Function is unreachable).
 * Amount is strictly computed on the server from platform_settings.
 */
export async function initPaymentSession(
  payment_type: PaymentType,
  options?: { property_id?: string; channels?: PaymentChannel[] },
): Promise<InitializedPayment> {
  if (!isConfigured) {
    throw new Error('Supabase is not connected yet. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  }

  const payload = {
    payment_type,
    property_id: options?.property_id,
    channels: options?.channels,
  }

  const { data, error } = await supabase.functions.invoke('initialize-payment', {
    body: payload,
  })

  if (!error && data?.authorization_url && data?.reference) {
    return data as InitializedPayment
  }

  if (error) {
    if (isEdgeTransportFailure(error)) {
      return await callServerPaystack<InitializedPayment>('/api/paystack/initialize', payload)
    }
    throw new Error(await extractEdgeError(error))
  }

  throw new Error('Could not start Paystack checkout')
}

/** Calls verify-payment Edge Function (or Express server fallback) to verify directly with Paystack and apply SQL settlement. */
export async function verifyPaystackReference(reference: string): Promise<VerifiedPaymentResult> {
  if (!isConfigured) {
    throw new Error('Supabase is not connected yet. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  }

  const { data, error } = await supabase.functions.invoke('verify-payment', {
    body: { reference },
  })

  if (!error && data) {
    return data as VerifiedPaymentResult
  }

  if (error) {
    if (isEdgeTransportFailure(error)) {
      return await callServerPaystack<VerifiedPaymentResult>('/api/paystack/verify', { reference })
    }
    throw new Error(await extractEdgeError(error))
  }

  throw new Error('Could not verify Paystack payment')
}

/** Opens the Paystack Inline modal using a server-initialized access_code. */
export async function openPaystackInline(
  accessCode: string,
  callbacks: {
    onSuccess: (reference: string) => void
    onCancel: () => void
    onError: (message: string) => void
  },
) {
  const cleanCode = typeof accessCode === 'string' ? accessCode.trim() : ''
  if (!cleanCode) {
    callbacks.onError('Missing Paystack access code.')
    return
  }
  try {
    const { default: PaystackPop } = await import('@paystack/inline-js')
    const popup = new PaystackPop()
    popup.resumeTransaction(cleanCode, {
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
  } catch (err: any) {
    callbacks.onError(err?.message || 'Paystack checkout could not launch inline popup.')
  }
}

export function openHostedPaystack(authorizationUrl: string) {
  const inIframe = typeof window !== 'undefined' && window.self !== window.top
  if (inIframe) {
    window.open(authorizationUrl, '_blank', 'noopener,noreferrer')
  } else {
    window.location.assign(authorizationUrl)
  }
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

  if (init && typeof init.access_code === 'string' && init.access_code.trim()) {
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
          const lower = String(msg ?? '').toLowerCase()
          if (
            init.authorization_url &&
            (lower.includes('access_code') || lower.includes('null') || lower.includes('undefined'))
          ) {
            openHostedPaystack(init.authorization_url)
            resolve()
            return
          }
          reject(new Error(msg))
        },
      })
    })
    return
  }

  openHostedPaystack(init.authorization_url)
}

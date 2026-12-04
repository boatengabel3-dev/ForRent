import { createClient } from '@supabase/supabase-js'
import type { Request } from 'express'

export interface VerifiedCaller {
  id: string
  email: string
  role: 'tenant' | 'landlord' | 'admin'
}

const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim()
const supabaseAnon = (process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '').trim()

export const isSupabaseConfiguredOnServer = Boolean(supabaseUrl && supabaseAnon)

export async function verifyBearerToken(token?: string | null): Promise<VerifiedCaller | null> {
  if (!isSupabaseConfiguredOnServer || !token) return null
  try {
    const client = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data, error } = await client.auth.getUser(token)
    if (error || !data.user) return null
    const { data: profile } = await client
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .maybeSingle()

    const role = (profile?.role as VerifiedCaller['role']) || 'tenant'
    return {
      id: data.user.id,
      email: data.user.email || '',
      role,
    }
  } catch {
    return null
  }
}

export async function getCallerFromRequest(req: Request): Promise<VerifiedCaller | null> {
  const authHeader = req.headers.authorization || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  return verifyBearerToken(token)
}

// Lightweight per-IP sliding-window rate limiter to protect AI routes
const ipHits: Record<string, number[]> = {}

export function checkRateLimit(ip: string, limit = 60, windowMs = 60_000): boolean {
  const now = Date.now()
  const key = ip || 'unknown'
  const hits = (ipHits[key] || []).filter((t) => now - t < windowMs)
  if (hits.length >= limit) {
    ipHits[key] = hits
    return false
  }
  hits.push(now)
  ipHits[key] = hits
  return true
}

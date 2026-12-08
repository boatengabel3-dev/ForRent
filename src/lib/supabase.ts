import { createClient } from '@supabase/supabase-js'

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const anon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

// Snapshot initial search/hash before Supabase's detectSessionInUrl clears URL auth tokens.
export const initialAuthParams =
  typeof window !== 'undefined'
    ? { search: window.location.search, hash: window.location.hash }
    : { search: '', hash: '' }

export const isConfigured = Boolean(url && anon)
// Only the public anon key is ever used in the browser. Row Level Security protects the data.
export const supabase = createClient(url || 'http://localhost:54321', anon || 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
})

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isConfigured, supabase } from '../lib/supabase'
import { isAdminConsoleAccessible } from '../lib/adminAccess'
import type { Profile, Role } from '../lib/types'

interface Auth {
  session: Session | null
  profile: Profile | null
  loading: boolean
  profileMissing: boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}
const Ctx = createContext<Auth>({
  session: null,
  profile: null,
  loading: true,
  profileMissing: false,
  refreshProfile: async () => {},
  signOut: async () => {},
})
export const useAuth = () => useContext(Ctx)
export const homeFor = (role?: Role | null) =>
  role === 'admin' && isAdminConsoleAccessible() ? '/admin' : '/home'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(isConfigured)
  const [profileMissing, setProfileMissing] = useState(false)

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      if (!s) {
        setProfile(null)
        setProfileMissing(false)
        setLoading(false)
      }
    })
    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key.includes('auth-token')) {
        supabase.auth.getSession().then(({ data }) => setSession(data.session))
      }
    }
    window.addEventListener('storage', onStorage)
    return () => {
      sub.subscription.unsubscribe()
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const load = useCallback(async (uid: string) => {
    setLoading(true)
    setProfileMissing(false)
    let { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
    if (!data) {
      await new Promise((r) => setTimeout(r, 450))
      const retry = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
      data = retry.data
    }
    setProfile((data as Profile) ?? null)
    setProfileMissing(!data)
    setLoading(false)
  }, [])

  // Load the profile in an effect (not inside the auth callback) to avoid auth-client deadlocks.
  useEffect(() => {
    if (session?.user.id) load(session.user.id)
  }, [session?.user.id, load])

  const value: Auth = {
    session,
    profile,
    loading,
    profileMissing,
    refreshProfile: async () => {
      if (session) await load(session.user.id)
    },
    signOut: async () => {
      await supabase.auth.signOut()
      setProfile(null)
      setProfileMissing(false)
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

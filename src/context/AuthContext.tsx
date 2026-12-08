import { createContext, useContext, useEffect, useRef, useState, useCallback, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isConfigured, supabase } from '../lib/supabase'
import { isAdminConsoleAccessible } from '../lib/adminAccess'
import type { Profile, Role } from '../lib/types'

export interface RoleDiagnostic {
  profileRole: Role | null
  userRolesRole: Role | null
  appMetadataRole: Role | null
  effectiveRole: Role | null
  userRolesTableMissing: boolean
}

interface Auth {
  session: Session | null
  profile: Profile | null
  loading: boolean
  profileMissing: boolean
  roleDiagnostic: RoleDiagnostic
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const EMPTY_DIAG: RoleDiagnostic = {
  profileRole: null,
  userRolesRole: null,
  appMetadataRole: null,
  effectiveRole: null,
  userRolesTableMissing: false,
}

const Ctx = createContext<Auth>({
  session: null,
  profile: null,
  loading: true,
  profileMissing: false,
  roleDiagnostic: EMPTY_DIAG,
  refreshProfile: async () => {},
  signOut: async () => {},
})

export const useAuth = () => useContext(Ctx)
export const homeFor = (role?: Role | null) =>
  role === 'admin' && isAdminConsoleAccessible() ? '/admin' : '/home'

const VALID_ROLES = new Set<Role>(['tenant', 'landlord', 'admin'])
function asRole(v: unknown): Role | null {
  return typeof v === 'string' && VALID_ROLES.has(v as Role) ? (v as Role) : null
}

async function readUserRolesFallback(uid: string): Promise<{ role: Role | null; tableMissing: boolean }> {
  try {
    const { data, error } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', uid)
      .maybeSingle()

    if (error) {
      const msg = `${error.code ?? ''} ${error.message ?? ''}`.toLowerCase()
      const missing =
        msg.includes('does not exist') ||
        msg.includes('could not find the table') ||
        msg.includes('42p01') ||
        msg.includes('pgrst205')
      return { role: null, tableMissing: missing }
    }

    return { role: asRole((data as { role?: unknown } | null)?.role), tableMissing: false }
  } catch {
    return { role: null, tableMissing: true }
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(isConfigured)
  const [profileMissing, setProfileMissing] = useState(false)
  const [roleDiagnostic, setRoleDiagnostic] = useState<RoleDiagnostic>(EMPTY_DIAG)

  const prevUidRef = useRef<string | null>(null)

  useEffect(() => {
    if (!isConfigured) {
      setLoading(false)
      return
    }
    let mounted = true
    const safetyTimer = window.setTimeout(() => {
      if (mounted) setLoading(false)
    }, 6000)

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return
        prevUidRef.current = data.session?.user?.id ?? null
        setSession(data.session)
        if (!data.session) setLoading(false)
      })
      .catch(() => {
        if (mounted) setLoading(false)
      })

    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      const nextUid = s?.user?.id ?? null
      const prevUid = prevUidRef.current
      prevUidRef.current = nextUid

      if (!s) {
        setSession(null)
        setProfile(null)
        setProfileMissing(false)
        setRoleDiagnostic(EMPTY_DIAG)
        setLoading(false)
        return
      }
      if (prevUid !== nextUid) {
        setLoading(true)
      }
      setSession(s)
    })

    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key.includes('auth-token')) {
        void supabase.auth.getSession().then(({ data }) => {
          if (mounted) setSession(data.session)
        })
      }
    }
    window.addEventListener('storage', onStorage)
    return () => {
      mounted = false
      window.clearTimeout(safetyTimer)
      sub.subscription.unsubscribe()
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const load = useCallback(async (uid: string, activeSession: Session | null) => {
    setProfileMissing(false)
    try {
      let { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
      if (!data) {
        await new Promise((r) => setTimeout(r, 450))
        const retry = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
        data = retry.data
      }

      // Check server-controlled app_metadata and optional user_roles table alongside public.profiles
      const appMetadataRole = asRole(activeSession?.user?.app_metadata?.role)
      const ur = await readUserRolesFallback(uid)
      const dbProfile = (data as Profile) ?? null
      const profileRole = asRole(dbProfile?.role)

      const effectiveRole: Role | null =
        profileRole === 'admin' || ur.role === 'admin' || appMetadataRole === 'admin'
          ? 'admin'
          : profileRole ?? ur.role ?? appMetadataRole

      setRoleDiagnostic({
        profileRole,
        userRolesRole: ur.role,
        appMetadataRole,
        effectiveRole,
        userRolesTableMissing: ur.tableMissing,
      })

      if (dbProfile) {
        setProfile({
          ...dbProfile,
          role: effectiveRole ?? dbProfile.role,
        })
        setProfileMissing(false)
      } else if (effectiveRole === 'admin' && activeSession?.user) {
        setProfile({
          id: uid,
          full_name:
            (activeSession.user.user_metadata?.full_name as string) ||
            activeSession.user.email ||
            'Administrator',
          email: activeSession.user.email || '',
          phone: null,
          avatar_url: null,
          role: 'admin',
          account_status: 'active',
          role_locked: true,
          created_at: activeSession.user.created_at || new Date().toISOString(),
        })
        setProfileMissing(false)
      } else {
        setProfile(null)
        setProfileMissing(true)
      }
    } catch {
      // Keep UI responsive instead of hanging if Supabase request fails
    } finally {
      setLoading(false)
    }
  }, [])

  // Load profile and role metadata outside onAuthStateChange to avoid Supabase auth lock deadlocks.
  useEffect(() => {
    if (session?.user.id) {
      void load(session.user.id, session)
    }
  }, [session?.user.id, load])

  const value: Auth = {
    session,
    profile,
    loading,
    profileMissing,
    roleDiagnostic,
    refreshProfile: async () => {
      if (!isConfigured) return
      const { data } = await supabase.auth.getSession()
      const freshSession = data.session ?? session
      if (freshSession?.user.id) {
        setSession(freshSession)
        await load(freshSession.user.id, freshSession)
      }
    },
    signOut: async () => {
      await supabase.auth.signOut()
      setProfile(null)
      setProfileMissing(false)
      setRoleDiagnostic(EMPTY_DIAG)
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

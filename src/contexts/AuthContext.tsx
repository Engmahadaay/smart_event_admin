import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { AppRole, Profile } from '@/types/database'

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  isAuthenticated: boolean
  canWrite: boolean
  isAdmin: boolean
  isStaff: boolean
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<{ error: string | null }>
  updatePassword: (password: string) => Promise<{ error: string | null }>
  refreshProfile: () => Promise<void>
  hasRole: (...roles: AppRole[]) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      console.error(error)
      setProfile(null)
      return
    }
    setProfile(data as Profile | null)
  }, [])

  const refreshProfile = useCallback(async () => {
    if (session?.user?.id) await fetchProfile(session.user.id)
  }, [fetchProfile, session?.user?.id])

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      if (data.session?.user) {
        void fetchProfile(data.session.user.id).finally(() => {
          if (mounted) setLoading(false)
        })
      } else {
        setLoading(false)
      }
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (next?.user) void fetchProfile(next.user.id)
      else setProfile(null)
    })

    return () => {
      mounted = false
      sub.subscription.unsubscribe()
    }
  }, [fetchProfile])

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { error: error.message }

    if (data.user) {
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle()

      const p = profileData as Profile | null
      if (!p || !['admin', 'organizer'].includes(p.role)) {
        await supabase.auth.signOut()
        return { error: 'Admin or organizer access required.' }
      }

      // Best-effort audit log (table may be missing before admin migration)
      void supabase.from('activity_logs').insert({
        actor_id: data.user.id,
        action: 'admin_login',
        entity_type: 'auth',
        details: { email },
      })
    }

    return { error: null }
  }, [])

  const signOut = useCallback(async () => {
    if (session?.user?.id) {
      void supabase.from('activity_logs').insert({
        actor_id: session.user.id,
        action: 'admin_logout',
        entity_type: 'auth',
      })
    }
    await supabase.auth.signOut()
    setProfile(null)
  }, [session?.user?.id])

  const resetPassword = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    return { error: error?.message ?? null }
  }, [])

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password })
    return { error: error?.message ?? null }
  }, [])

  const hasRole = useCallback(
    (...roles: AppRole[]) => (profile ? roles.includes(profile.role) : false),
    [profile],
  )

  const isStaff = profile?.role === 'admin' || profile?.role === 'organizer'
  const isAdmin = profile?.role === 'admin'

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      isAuthenticated: !!session && !!profile && isStaff,
      canWrite: isStaff,
      isAdmin,
      isStaff: !!isStaff,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
      refreshProfile,
      hasRole,
    }),
    [
      session,
      profile,
      loading,
      isStaff,
      isAdmin,
      signIn,
      signOut,
      resetPassword,
      updatePassword,
      refreshProfile,
      hasRole,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

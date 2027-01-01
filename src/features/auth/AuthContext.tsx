import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase'
import type { Profile, UserRole } from '@/types/database'

interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  profileError: string | null
  isConfigured: boolean
  isPasswordRecovery: boolean
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  clearPasswordRecovery: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function getDefaultDashboardPath(role: UserRole): string {
  switch (role) {
    case 'admin':
      return '/admin'
    case 'librarian':
      return '/librarian'
    case 'student':
    default:
      return '/student'
  }
}

export function getPortalLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Administration'
    case 'librarian':
      return 'Librarian Desk'
    case 'student':
    default:
      return 'My Library'
  }
}

function mapAuthErrorMessage(rawMessage: string): string {
  const normalized = rawMessage.toLowerCase()
  if (
    normalized.includes('invalid login credentials') ||
    normalized.includes('invalid_credentials')
  ) {
    return 'Incorrect email address or password. Please verify your credentials and try again.'
  }
  if (normalized.includes('email not confirmed')) {
    return 'Your email address has not been confirmed yet. Contact a library administrator.'
  }
  if (normalized.includes('too many requests')) {
    return 'Too many sign-in attempts. Please wait a moment before trying again.'
  }
  return 'Unable to sign in right now. Please check your network connection and try again.'
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured)
  const [profileError, setProfileError] = useState<string | null>(null)
  const loadedUserIdRef = useRef<string | null>(null)
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return (
      window.location.hash.includes('type=recovery') ||
      window.location.search.includes('type=recovery')
    )
  })

  const loadProfile = useCallback(async (userId: string) => {
    if (!isSupabaseConfigured) return
    setProfileError(null)
    const supabase = getSupabaseClient()
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      loadedUserIdRef.current = null
      setProfile(null)
      setProfileError(
        'Could not load your library profile. Please refresh or contact library support.'
      )
      return
    }

    if (!data) {
      loadedUserIdRef.current = null
      setProfile(null)
      setProfileError(
        'Your account exists in authentication, but no library profile was found. Contact an administrator.'
      )
      return
    }

    loadedUserIdRef.current = userId
    setProfile(data as Profile)
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!session?.user?.id) return
    await loadProfile(session.user.id)
  }, [loadProfile, session?.user?.id])

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    const supabase = getSupabaseClient()
    let active = true

    async function init() {
      setLoading(true)
      const {
        data: { session: initialSession },
        error,
      } = await supabase.auth.getSession()

      if (!active) return

      if (error) {
        loadedUserIdRef.current = null
        setSession(null)
        setProfile(null)
        setProfileError('Unable to restore your previous session. Please sign in again.')
        setLoading(false)
        return
      }

      setSession(initialSession)
      if (initialSession?.user?.id) {
        await loadProfile(initialSession.user.id)
      } else {
        loadedUserIdRef.current = null
        setProfile(null)
      }
      if (active) setLoading(false)
    }

    void init()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true)
      }
      setSession(nextSession)

      const nextUserId = nextSession?.user?.id
      if (!nextUserId) {
        loadedUserIdRef.current = null
        setProfile(null)
        setProfileError(null)
        setLoading(false)
        return
      }

      // Preserve mounted views & local state on background token refreshes for the same user
      if (loadedUserIdRef.current === nextUserId) {
        if (event === 'USER_UPDATED') {
          void loadProfile(nextUserId)
        }
        setLoading(false)
        return
      }

      setLoading(true)
      void loadProfile(nextUserId).finally(() => {
        if (active) setLoading(false)
      })
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [loadProfile])

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      if (!isSupabaseConfigured) {
        return {
          error:
            'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local.',
        }
      }

      const supabase = getSupabaseClient()
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (error) {
        return { error: mapAuthErrorMessage(error.message) }
      }

      if (data.user?.id) {
        await loadProfile(data.user.id)
      }

      return { error: null }
    },
    [loadProfile]
  )

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setSession(null)
      setProfile(null)
      return
    }
    const supabase = getSupabaseClient()
    await supabase.auth.signOut()
    loadedUserIdRef.current = null
    setSession(null)
    setProfile(null)
    setProfileError(null)
    setIsPasswordRecovery(false)
  }, [])

  const clearPasswordRecovery = useCallback(() => {
    setIsPasswordRecovery(false)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      profileError,
      isConfigured: isSupabaseConfigured,
      isPasswordRecovery,
      signIn,
      signOut,
      refreshProfile,
      clearPasswordRecovery,
    }),
    [
      session,
      profile,
      loading,
      profileError,
      isPasswordRecovery,
      signIn,
      signOut,
      refreshProfile,
      clearPasswordRecovery,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}

import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { openSaved, wipeSaved } from '@/lib/offline/saved'
import { leaveThisPhone } from '@/features/push/push'
import { keptSession, supabase } from '@/lib/supabase/client'
import { passwordIsTemporary } from '@/lib/supabase/passwordRpc'
import { clearLoginEnded, signedOut, signOutHere } from '@/lib/supabase/loginEnded'
import { useToasts } from '@/lib/toast'
import type { AppRole } from './roles'

type AuthState = {
  loading: boolean
  session: Session | null
  /** ACTIVE roles only. Suspended roles never appear here. */
  roles: AppRole[]
  /** Signed in, but the roles could not be read (no connection). This is not the same as having no access. */
  offline: boolean
  retry: () => void
  /** Why the roles could not be read. */
  problem: unknown
  /** The password is one staff made: the app waits until the person chooses their own. */
  temporaryPassword: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  // An expired token takes supabase up to half a minute to give up on without internet. The app opens on the kept login
  // meanwhile; a revoked one is signed out as soon as the server says so.
  const [expired] = useState(() => {
    const kept = keptSession()
    return kept && (kept.expires_at ?? 0) * 1000 < Date.now() ? kept : null
  })
  const [session, setSession] = useState<Session | null>(expired)
  const [initialised, setInitialised] = useState(!!expired)
  const lastUser = useRef(expired?.user.id)

  useEffect(() => {
    const take = (next: Session | null) => {
      if (next && lastUser.current && next.user.id !== lastUser.current) queryClient.clear()
      lastUser.current = next?.user.id
      setSession(next)
    }
    supabase.auth.getSession().then(({ data }) => {
      const next = data.session ?? keptSession()
      if (!next) void wipeSaved()
      take(next)
      setInitialised(true)
    })
    // Keep this callback synchronous: no Supabase calls inside it.
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_IN') clearLoginEnded()
      take(next ?? (event === 'SIGNED_OUT' ? null : keptSession()))
      if (event === 'SIGNED_OUT') {
        signedOut()
        void wipeSaved()
        queryClient.clear() // drop all user-scoped cache
        try { sessionStorage.clear() } catch { /* storage blocked */ } // Markr chat answer, nav trail, form drafts
        useToasts.getState().clear()
      }
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  const userId = session?.user.id
  // The saved results go into the cache before anything asks for the roles. A stuck storage does not hold the app up.
  const [savedFor, setSavedFor] = useState<string>()
  useEffect(() => {
    if (!userId) return
    let live = true
    void Promise.race([openSaved(queryClient, userId), new Promise((r) => setTimeout(r, 2000))]).finally(() => live && setSavedFor(userId))
    return () => { live = false }
  }, [queryClient, userId])
  const restored = !!userId && savedFor === userId

  const rolesQuery = useQuery({
    queryKey: ['auth', 'roles', userId],
    enabled: restored,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId!)
        .eq('status', 'ACTIVE')
      if (error) throw error
      return data.map((r) => r.role)
    },
  })

  // Asked beside the roles, and its last answer is kept, so it adds no wait. Anything but a clear yes lets the person in.
  const temporary = useQuery({
    queryKey: ['auth', 'temporary-password', userId],
    enabled: restored,
    queryFn: passwordIsTemporary,
  })

  const { refetch } = rolesQuery
  const offline = !!userId && !rolesQuery.data && (rolesQuery.isError || rolesQuery.fetchStatus === 'paused')
  const value = useMemo<AuthState>(
    () => ({
      loading: !initialised || (!!userId && (!restored || ((rolesQuery.isPending || temporary.isPending) && !offline))),
      session,
      roles: rolesQuery.data ?? [],
      offline,
      problem: rolesQuery.error,
      temporaryPassword: temporary.data === true,
      retry: () => void refetch(),
      signOut: async () => {
        await leaveThisPhone() // while the session can still remove this device's row
        await wipeSaved()
        await signOutHere()
        await wipeSaved()
        queryClient.clear()
        try { sessionStorage.clear() } catch { /* storage blocked */ }
      },
    }),
    [initialised, restored, userId, rolesQuery.isPending, rolesQuery.data, rolesQuery.error, temporary.isPending, temporary.data, offline, refetch, session, queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

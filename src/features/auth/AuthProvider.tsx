import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { openSaved, wipeSaved } from '@/lib/offline/saved'
import { keptSession, supabase } from '@/lib/supabase/client'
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
      take(next ?? (event === 'SIGNED_OUT' ? null : keptSession()))
      if (event === 'SIGNED_OUT') {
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

  const { refetch } = rolesQuery
  const offline = !!userId && !rolesQuery.data && (rolesQuery.isError || rolesQuery.fetchStatus === 'paused')
  const value = useMemo<AuthState>(
    () => ({
      loading: !initialised || (!!userId && (!restored || (rolesQuery.isPending && !offline))),
      session,
      roles: rolesQuery.data ?? [],
      offline,
      retry: () => void refetch(),
      signOut: async () => {
        await wipeSaved()
        const { error } = await supabase.auth.signOut()
        // Without internet the server cannot be told: this device is logged out all the same.
        if (error) await supabase.auth.signOut({ scope: 'local' })
        await wipeSaved()
        queryClient.clear()
        try { sessionStorage.clear() } catch { /* storage blocked */ }
      },
    }),
    [initialised, restored, userId, rolesQuery.isPending, rolesQuery.data, offline, refetch, session, queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase/client'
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
  const [session, setSession] = useState<Session | null>(null)
  const [initialised, setInitialised] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setInitialised(true)
    })
    // Keep this callback synchronous: no Supabase calls inside it.
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'SIGNED_OUT') {
        queryClient.clear() // drop all user-scoped cache
        try { sessionStorage.clear() } catch { /* storage blocked */ } // Markr chat answer, nav trail, form drafts
        useToasts.getState().clear()
      }
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  const userId = session?.user.id
  const rolesQuery = useQuery({
    queryKey: ['auth', 'roles', userId],
    enabled: !!userId,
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
      loading: !initialised || (!!userId && rolesQuery.isPending && !offline),
      session,
      roles: rolesQuery.data ?? [],
      offline,
      retry: () => void refetch(),
      signOut: async () => {
        await supabase.auth.signOut()
        queryClient.clear()
        try { sessionStorage.clear() } catch { /* storage blocked */ }
      },
    }),
    [initialised, userId, rolesQuery.isPending, rolesQuery.data, offline, refetch, session, queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

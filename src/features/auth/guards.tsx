import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './AuthProvider'
import { pickHome, type AppRole } from './roles'
import { FullScreenSpinner } from '@/components/shared/Spinner'

// UX only. RLS and Edge Function checks are the security boundary.
export function RequireRole({ role }: { role: AppRole }) {
  const { loading, session, roles } = useAuth()
  const location = useLocation()

  if (loading) return <FullScreenSpinner />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />
  if (roles.length === 0) return <Navigate to="/no-access" replace />
  if (!roles.includes(role)) return <Navigate to={pickHome(roles)!} replace />
  return <Outlet />
}

/** Public-only pages (login): send signed-in users to their area. */
export function RedirectIfSignedIn() {
  const { loading, session, roles } = useAuth()
  const location = useLocation()
  if (loading) return <FullScreenSpinner />
  // Someone sent to the login page from a deep link goes back to it; the role guard sends them home if it is not theirs.
  const from = (location.state as { from?: string } | null)?.from
  if (session && roles.length > 0) return <Navigate to={from && from.startsWith('/') && from !== '/login' ? from : pickHome(roles)!} replace />
  return <Outlet />
}

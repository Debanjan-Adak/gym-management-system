import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './AuthProvider'
import { pickHome, type AppRole } from './roles'
import { FullScreenMessage } from '@/components/shared/FullScreenMessage'

// UX only. RLS and Edge Function checks are the security boundary.
export function RequireRole({ role }: { role: AppRole }) {
  const { loading, session, roles } = useAuth()
  const location = useLocation()

  if (loading) return <FullScreenMessage title="Loading…" />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (roles.length === 0) return <Navigate to="/no-access" replace />
  if (!roles.includes(role)) return <Navigate to={pickHome(roles)!} replace />
  return <Outlet />
}

/** Public-only pages (login): send signed-in users to their area. */
export function RedirectIfSignedIn() {
  const { loading, session, roles } = useAuth()
  if (loading) return <FullScreenMessage title="Loading…" />
  if (session && roles.length > 0) return <Navigate to={pickHome(roles)!} replace />
  return <Outlet />
}

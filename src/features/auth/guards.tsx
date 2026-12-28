import { useState } from 'react'
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router'
import { useAuth } from './AuthProvider'
import { NoConnection } from './NoConnection'
import { OwnPasswordStep } from './OwnPasswordStep'
import { pickHome, type AppRole } from './roles'
import { Splash } from '@/components/shared/Splash'

// UX only. RLS and Edge Function checks are the security boundary.
export function RequireRole({ role }: { role: AppRole }) {
  const { loading, session, roles, offline, temporaryPassword } = useAuth()
  const location = useLocation()

  if (loading) return <Splash />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />
  if (offline) return <NoConnection />
  if (roles.length === 0) return <Navigate to="/no-access" replace />
  if (!roles.includes(role)) return <Navigate to={pickHome(roles)!} replace />
  if (temporaryPassword) return <OwnPasswordStep />
  return <Outlet />
}

/** The gym's public front page. Nobody who is logged in lands on it, and the installed app opens on the login page instead.
 *  "See page" in the owner's settings asks for it with ?preview. */
export function PublicHome() {
  const { loading, session } = useAuth()
  const [params] = useSearchParams()
  if (params.has('preview')) return <Outlet />
  if (!loading && !session && window.matchMedia('(display-mode: standalone)').matches) return <Navigate to="/login" replace />
  return <RedirectIfSignedIn />
}

/** Public-only pages (login): send signed-in users to their area. */
export function RedirectIfSignedIn() {
  const { loading, session, roles, offline } = useAuth()
  const location = useLocation()
  // Once the form is showing it stays until the person's area opens, so logging in never flashes an empty page.
  const [shown, setShown] = useState(false)
  if (!loading && !session && !shown) setShown(true)
  if (loading) return shown ? <Outlet /> : <Splash />
  if (offline) return <NoConnection />
  if (session && roles.length === 0) return <Navigate to="/no-access" replace />
  // Someone sent to the login page from a deep link goes back to it; the role guard sends them home if it is not theirs.
  const from = (location.state as { from?: string } | null)?.from
  if (session) return <Navigate to={from && from.startsWith('/') && from !== '/login' ? from : pickHome(roles)!} replace />
  return <Outlet />
}

import { Navigate } from 'react-router'
import { FullScreenMessage } from '@/components/shared/FullScreenMessage'
import { PageSkeleton } from '@/components/shared/Skeleton'
import { primaryBtn } from '@/components/shared/Field'
import { useAuth } from './AuthProvider'
import { NoConnection } from './NoConnection'

export default function NoAccessPage() {
  const { loading, session, offline, signOut } = useAuth()
  if (loading) return <PageSkeleton />
  if (!session) return <Navigate to="/login" replace />
  if (offline) return <NoConnection />
  return (
    <FullScreenMessage title="No access">
      <p className="text-muted-foreground">Your account isn't active yet. Ask the front desk.</p>
      <button onClick={signOut} className={primaryBtn}>Log out</button>
    </FullScreenMessage>
  )
}

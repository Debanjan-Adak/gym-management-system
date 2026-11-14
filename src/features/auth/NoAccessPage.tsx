import { Navigate } from 'react-router'
import { FullScreenMessage } from '@/components/shared/FullScreenMessage'
import { FullScreenSpinner } from '@/components/shared/Spinner'
import { primaryBtn } from '@/components/shared/Field'
import { useAuth } from './AuthProvider'

export default function NoAccessPage() {
  const { loading, session, signOut } = useAuth()
  if (loading) return <FullScreenSpinner />
  if (!session) return <Navigate to="/login" replace />
  return (
    <FullScreenMessage title="No access">
      <p className="text-muted-foreground">Your account has no active role. Contact the front desk.</p>
      <button onClick={signOut} className={primaryBtn}>Log out</button>
    </FullScreenMessage>
  )
}

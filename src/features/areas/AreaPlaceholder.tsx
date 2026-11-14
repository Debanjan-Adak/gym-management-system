import { primaryBtn } from '@/components/shared/Field'
import { FullScreenMessage } from '@/components/shared/FullScreenMessage'
import { useAuth } from '@/features/auth/AuthProvider'

// Temporary: replaced by the real role dashboards.
export function AreaPlaceholder({ name }: { name: string }) {
  const { signOut } = useAuth()
  return (
    <FullScreenMessage title={`${name} area`}>
      <p className="text-muted-foreground">Signed in. This area is not built yet.</p>
      <button onClick={signOut} className={primaryBtn}>Log out</button>
    </FullScreenMessage>
  )
}

import { FullScreenMessage } from '@/components/shared/FullScreenMessage'
import { primaryBtn } from '@/components/shared/Field'
import { useAuth } from './AuthProvider'

/** Signed in, but the app could not reach the gym's data. It opens by itself when the connection is back. */
export function NoConnection() {
  const { retry } = useAuth()
  return (
    <FullScreenMessage title="No connection">
      <p className="text-muted-foreground">You are still logged in. Check your internet and try again.</p>
      <button type="button" onClick={retry} className={primaryBtn}>Try again</button>
    </FullScreenMessage>
  )
}

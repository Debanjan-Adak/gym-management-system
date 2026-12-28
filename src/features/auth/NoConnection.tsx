import { Unavailable } from '@/components/shared/Unavailable'
import { useAuth } from './AuthProvider'

/** Signed in, but the app could not reach the gym's data. It opens by itself when the connection is back. */
export function NoConnection() {
  const { retry, problem } = useAuth()
  // A request that never ran (no internet at all) has no error: that is the connection.
  return <Unavailable page error={problem ?? new TypeError('Failed to fetch')} onRetry={retry} />
}

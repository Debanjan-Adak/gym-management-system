import { staleWords, useStaleSince } from '@/lib/offline/stale'

/** One quiet line under the title while the screen shows older results. Always in the page, so it is read out when it fills. */
export function StaleLine() {
  const since = useStaleSince()
  return <p role="status" className="stale-line text-sm font-medium text-muted-foreground">{since === null ? '' : staleWords(since)}</p>
}

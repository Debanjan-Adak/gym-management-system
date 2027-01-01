import { WifiSlash } from '@phosphor-icons/react'
import { useEffect } from 'react'
import { staleWords, useStaleSince } from '@/lib/offline/stale'

/** A thin band across the very top while the connection is down, on every page. The page moves down by its height
 *  (--offline-h in index.css). Always in the page, so it is read out when it fills. */
export function OfflineBar() {
  const since = useStaleSince()
  const on = since !== null
  useEffect(() => {
    document.documentElement.toggleAttribute('data-offline', on)
    return () => document.documentElement.removeAttribute('data-offline')
  }, [on])
  return (
    <div role="status" className="offline-bar">
      {on && <p><WifiSlash size={20} weight="bold" aria-hidden="true" /><span>{staleWords(since)}</span></p>}
    </div>
  )
}

import { notifyManager, useQueryClient, type Query } from '@tanstack/react-query'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { isNetworkError } from './network'

/** Null while what is on screen is the latest. Else when the oldest result on screen was fetched (0: there is none). */
export function staleSince(online: boolean, queries: Query[]) {
  const shown = queries.filter((q) => q.getObserversCount() > 0 && q.state.data !== undefined)
  // A slow request is not stale, and neither is a refusal: only a connection that failed.
  if (online && !shown.some((q) => q.state.fetchStatus === 'paused' || isNetworkError(q.state.error))) return null
  return shown.length ? Math.min(...shown.map((q) => q.state.dataUpdatedAt)) : 0
}

const day = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

export function staleWords(since: number, now = new Date()) {
  if (!since) return 'Currently offline'
  const at = new Date(since)
  const time = at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toLowerCase()
  return `Currently offline. Updated ${day(at) === day(now) ? '' : `${day(at)}, `}${time}`
}

const onConnection = (cb: () => void) => {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

/** staleSince for the screen. It turns on after a second, so a blip does not flash, and off at once. */
export function useStaleSince() {
  const client = useQueryClient()
  const subscribe = useCallback((cb: () => void) => {
    const offCache = client.getQueryCache().subscribe(notifyManager.batchCalls(cb))
    const offConnection = onConnection(cb)
    return () => { offCache(); offConnection() }
  }, [client])
  const since = useSyncExternalStore(subscribe, () => staleSince(navigator.onLine, client.getQueryCache().getAll()), () => null)
  const stale = since !== null
  const [late, setLate] = useState(false)
  if (!stale && late) setLate(false)
  useEffect(() => {
    if (!stale) return
    const timer = setTimeout(() => setLate(true), 1000)
    return () => clearTimeout(timer)
  }, [stale])
  return stale && late ? since : null
}

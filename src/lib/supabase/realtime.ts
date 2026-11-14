import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { supabase } from './client'

let counter = 0

/**
 * Re-fetches a query whenever a table changes (RLS still decides which rows we hear about).
 *
 * Every call gets its OWN channel. Supabase returns the existing channel when a name is reused, and adding a
 * callback to an already-subscribed channel throws, so a shared name breaks as soon as two components on one
 * page (or React StrictMode's double effect) ask for the same table.
 */
export function useRealtimeInvalidate(opts: { table: string; filter?: string; queryKey: readonly unknown[]; enabled?: boolean }) {
  const queryClient = useQueryClient()
  const { table, filter, enabled = true } = opts
  const keyJson = JSON.stringify(opts.queryKey)

  useEffect(() => {
    if (!enabled) return
    const queryKey = JSON.parse(keyJson) as unknown[]
    const channel = supabase
      .channel(`rt-${table}-${++counter}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, () => {
        queryClient.invalidateQueries({ queryKey })
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [queryClient, table, filter, keyJson, enabled])
}

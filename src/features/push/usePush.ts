import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { toast } from '@/lib/toast'
import { phoneStatus, pushDb, storedOwner, subscription, thisPhone, turnOff, turnOn, type Status } from './push'

export type PushState = { status: Status; off: string[]; paused: string[] }
export const pushKey = (userId: string | undefined) => ['push', userId]

export function usePush(enabled = true) {
  const userId = useAuth().session?.user.id
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const query = useQuery({
    queryKey: pushKey(userId),
    enabled: enabled && !!userId,
    queryFn: async (): Promise<PushState> => {
      const status = phoneStatus(thisPhone())
      const none = { status, off: [], paused: [] }
      if (status !== 'off' || storedOwner() !== userId || thisPhone().permission !== 'granted') return none
      const sub = await subscription()
      if (!sub) return none
      const { data, error } = await pushDb.rpc('push_state', { p_endpoint: sub.endpoint })
      if (error) throw error
      const s = data as { on: boolean; off: string[]; paused: string[] }
      return { status: s.on ? 'on' : 'off', off: s.off, paused: s.paused }
    },
  })
  const run = async (work: () => Promise<void>, failed: string) => {
    setBusy(true)
    try { await work() } catch { toast({ tone: 'bad', title: failed }) }
    await qc.invalidateQueries({ queryKey: pushKey(userId) })
    setBusy(false)
  }
  return {
    userId,
    state: query.data,
    failed: query.isError,
    retry: () => void query.refetch(),
    busy,
    on: () => run(() => turnOn(userId!), 'Couldn’t turn on. Try again.'),
    off: () => run(turnOff, 'Couldn’t turn off. Try again.'),
  }
}

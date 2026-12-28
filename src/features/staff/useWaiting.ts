import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { splitQueue } from '../owner/finger-queue'

/** How many things wait for the desk or the owner, for the numbers in the menu. A count that fails to load is left out, never shown as 0. */
export function useWaiting() {
  return useQuery({
    queryKey: ['staff', 'waiting'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const head = { count: 'exact', head: true } as const
      const [registrations, payments, complaints, queue] = await Promise.all([
        supabase.from('registration_requests').select('id', head).eq('status', 'PENDING_REVIEW'),
        supabase.from('payments').select('id', head).eq('status', 'PENDING'),
        supabase.from('complaints').select('id', head).in('status', ['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS']),
        supabase.rpc('list_enrollment_queue'),
      ])
      const n = (r: { count: number | null; error: unknown }) => (r.error ? undefined : r.count ?? undefined)
      // Fingers not saved yet, the same rule as the Waiting list.
      const fingerprints = queue.error ? undefined : splitQueue(queue.data).waiting.length
      return { registrations: n(registrations), payments: n(payments), complaints: n(complaints), fingerprints }
    },
  }).data
}

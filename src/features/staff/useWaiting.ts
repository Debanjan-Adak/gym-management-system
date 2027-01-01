import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'react-router'
import { supabase } from '@/lib/supabase/client'
import { splitQueue } from '../owner/finger-queue'

/** How many things wait for the desk or the owner, for the numbers in the menu and on the tabs. A count that fails to load is left out,
 *  never shown as 0. The key starts with 'owner', so saving anything the owner or desk handles refreshes the numbers at once. */
export function useWaiting() {
  // Trainer applications are the owner's to decide, so the desk neither sees nor counts them.
  const desk = useLocation().pathname.startsWith('/reception')
  return useQuery({
    queryKey: ['owner', 'waiting', desk],
    refetchInterval: 60_000,
    queryFn: async () => {
      const head = { count: 'exact', head: true } as const
      const signUps = () => {
        const q = supabase.from('registration_requests').select('id', head)
        return desk ? q.eq('registration_type', 'MEMBER') : q
      }
      const [registrations, failed, payments, complaints, equipment, queue] = await Promise.all([
        signUps().eq('status', 'PENDING_REVIEW'),
        // Approved, but making the account failed: someone has to press Try again.
        signUps().eq('status', 'APPROVED').eq('provisioning_status', 'FAILED'),
        supabase.from('payments').select('id', head).eq('status', 'PENDING'),
        supabase.from('complaints').select('id', head).in('status', ['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS']),
        supabase.from('equipment_issues').select('id', head).in('status', ['OPEN', 'IN_PROGRESS']),
        supabase.rpc('list_enrollment_queue'),
      ])
      const n = (r: { count: number | null; error: unknown }) => (r.error ? undefined : r.count ?? undefined)
      // Fingers not saved yet, the same rule as the Waiting list.
      const fingerprints = queue.error ? undefined : splitQueue(queue.data).waiting.length
      return { registrations: n(registrations), failed: n(failed), payments: n(payments), complaints: n(complaints), equipment: n(equipment), fingerprints }
    },
  }).data
}

/** What the Registrations page has waiting: sign-ups to review, fingers to save and accounts that failed. Its tabs show the same three. */
export const atRegistrations = (w: { registrations?: number; fingerprints?: number; failed?: number } | undefined) =>
  w && (w.registrations ?? 0) + (w.fingerprints ?? 0) + (w.failed ?? 0)

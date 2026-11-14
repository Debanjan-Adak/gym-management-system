import { useQueryClient } from '@tanstack/react-query'
import { formatDuration, formatTime } from '@/lib/format'
import { useRealtimeEvents } from '@/lib/supabase/realtime'
import { toast } from '@/lib/toast'
import { useUserId } from './api'

type Visit = { check_in?: string; check_out?: string | null; status?: string }

/**
 * Pops a message at the top of the app the moment the member taps in or out at the door.
 * Fed by the live visit feed, so it only fires for new events (never for old visits when the app opens).
 */
export function useCheckInToasts() {
  const userId = useUserId()
  const queryClient = useQueryClient()

  useRealtimeEvents({ table: 'attendance_sessions', filter: `member_user_id=eq.${userId}` }, (change) => {
    const visit = change.new as Visit
    queryClient.invalidateQueries({ queryKey: ['member', userId, 'attendance'] })

    if (change.eventType === 'INSERT' && visit.status === 'ACTIVE' && visit.check_in) {
      toast({ tone: 'in', title: "You're in the gym", body: `Checked in at ${formatTime(visit.check_in)}` })
    } else if (change.eventType === 'UPDATE' && visit.check_in && visit.check_out && visit.status === 'COMPLETED') {
      toast({ tone: 'out', title: 'You left the gym', body: `Visit lasted ${formatDuration(visit.check_in, visit.check_out)}` })
    } else if (change.eventType === 'UPDATE' && visit.status === 'MANUALLY_CLOSED') {
      toast({ tone: 'out', title: 'Visit closed', body: 'You did not tap out, so it closed after 12 hours' })
    }
  })
}

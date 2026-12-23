import { CalendarBlank } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Row, RowGroup } from '@/components/kit'
import { supabase } from '@/lib/supabase/client'
import { useUserId } from './api'
import { relDay, shortDate, timeRange } from './dates'

// Training sessions your trainer has booked for you. Shown on Home so a new booking is easy to spot.

export function useUpcomingSessions() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'appointments'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const since = new Date(Date.now() - 3_600_000).toISOString() // a session that started within the hour still shows
      const { data, error } = await supabase
        .from('training_appointments')
        .select('id, starts_at, ends_at')
        .eq('status', 'SCHEDULED')
        .gte('ends_at', since)
        .order('starts_at')
        .limit(5)
      if (error) throw error
      return data
    },
  })
}

export function UpcomingSessions() {
  const { data, isPending, isError } = useUpcomingSessions()
  if (isError) return null // a failed load should not push an error onto Home
  return (
    <RowGroup title="Sessions" empty="No sessions booked." loading={isPending} skeletonRows={1} className="col-span-2 lg:col-span-4">
      {(data ?? []).map((s) => {
        const near = relDay(s.starts_at)
        const day = near === 'today' ? 'Today' : near === 'tomorrow' ? 'Tomorrow' : shortDate(s.starts_at)
        return <Row key={s.id} icon={CalendarBlank} title="Training" line={`${day}, ${timeRange(s.starts_at, s.ends_at).replace('–', 'to')}`} />
      })}
    </RowGroup>
  )
}

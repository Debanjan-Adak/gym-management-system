import { CalendarBlank } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { formatDuration } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { useUserId } from './api'
import { relDay, shortDate, timeRange } from './dates'

// Training sessions your trainer has booked for you. Shown on Home so a new booking is easy to spot.

function useUpcomingSessions() {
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
    <div className="col-span-2 lg:col-span-4">
      <ListCard title="Upcoming sessions" empty={!isPending && data?.length === 0 ? 'No sessions booked' : undefined}>
        {(data ?? []).map((s) => (
          <CompactRow
            key={s.id}
            avatar={<Avatar><CalendarBlank size={22} /></Avatar>}
            title="Training session"
            meta={`${['today', 'tomorrow'].includes(relDay(s.starts_at)) ? relDay(s.starts_at).replace(/^./, (c) => c.toUpperCase()) : shortDate(s.starts_at)}, ${timeRange(s.starts_at, s.ends_at)}`}
            value={<span className="text-sm font-semibold tabular-nums">{formatDuration(s.starts_at, s.ends_at)}</span>}
          />
        ))}
      </ListCard>
    </div>
  )
}

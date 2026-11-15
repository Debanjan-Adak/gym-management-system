import { CalendarBlank } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { formatAgo, formatDateTime } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { useUserId } from './api'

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
        {(data ?? []).map((s) => {
          const minutes = Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60000)
          return (
            <ListItem
              key={s.id}
              avatar={<Avatar><CalendarBlank size={22} /></Avatar>}
              who="Training session"
              aside={<span className="font-dot text-2xl leading-none">{minutes}m</span>}
              date={formatDateTime(s.starts_at)}
              ago={formatAgo(s.starts_at)}
            />
          )
        })}
      </ListCard>
    </div>
  )
}

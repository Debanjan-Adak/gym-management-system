import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/fetchAll'
import { addDays, istStart } from '../ist'
import type { StaffScan } from '../staff-api'

/** Everyone's judged day (owner only). The key sits under the staff-pay key, so a correction refreshes it. */
export function useTeamDay(date: string) {
  return useQuery({
    queryKey: ['owner', 'staff-pay', 'team-day', date],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_staff_days', { p_from: date, p_to: date })
      if (error) throw error
      return data
    },
  })
}

/** Everyone's judged days and taps over a range (owner only), both dates included. The database judges two months at most, so a
 *  longer range is asked for in parts. */
export function useTeamPeriod(userIds: string[], from: string, to: string) {
  return useQuery({
    queryKey: ['owner', 'staff-pay', 'team-period', userIds.join(','), from, to],
    enabled: userIds.length > 0,
    queryFn: async () => {
      const parts: { p_from: string; p_to: string }[] = []
      for (let a = from; a <= to; a = addDays(a, 60)) parts.push({ p_from: a, p_to: addDays(a, 59) < to ? addDays(a, 59) : to })
      const [scans, ...days] = await Promise.all([
        fetchAll<StaffScan>((a, b) => supabase.from('attendance_sessions').select('member_user_id, check_in, check_out, status')
          .in('member_user_id', userIds).gte('check_in', istStart(from)).lt('check_in', istStart(addDays(to, 1))).order('check_in').order('id').range(a, b)),
        ...parts.map(async (p) => {
          const { data, error } = await supabase.rpc('owner_staff_days', p)
          if (error) throw error
          return data
        }),
      ])
      return { scans, days: days.flat() }
    },
  })
}

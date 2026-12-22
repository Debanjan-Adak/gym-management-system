import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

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

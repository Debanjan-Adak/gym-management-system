import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

/** Members arriving and leaving by weekday and hour, both dates included. */
export function useArrivals(from: string, to: string) {
  return useQuery({
    queryKey: ['owner', 'arrivals', from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('member_arrivals', { p_from: from, p_to: to })
      if (error) throw error
      return data
    },
    // The old bars stay until the new ones arrive, so they move instead of blinking.
    placeholderData: (prev) => prev,
  })
}

/** Each member's usual arrival, exit and stay, both dates included. */
export function useTimings(from: string, to: string) {
  return useQuery({
    queryKey: ['owner', 'timings', from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('member_timings', { p_from: from, p_to: to })
      if (error) throw error
      return data
    },
    placeholderData: (prev) => prev,
  })
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

// Days the gym is closed (holidays). Every active role can read; only the owner can write (RLS on gym_closures).

/** Closed days between two dates (YYYY-MM-DD, both included), as a map of date -> reason. */
export function useClosures(from: string, to: string) {
  return useQuery({
    queryKey: ['closures', from, to],
    queryFn: async () => {
      const { data, error } = await supabase.from('gym_closures').select('closed_on, reason').gte('closed_on', from).lte('closed_on', to).order('closed_on')
      if (error) throw error
      return new Map(data.map((c) => [c.closed_on, c.reason]))
    },
  })
}

export function useClosureActions() {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: ['closures'] })
  const mark = useMutation({
    // One day or a run of days (a holiday spanning several), with one reason, in one request.
    // `keep` leaves days that are closed already, and their reason, as they are.
    mutationFn: async ({ dates, reason, keep }: { dates: string[]; reason: string; keep?: boolean }) => {
      const { error } = await supabase.from('gym_closures').upsert(dates.map((closed_on) => ({ closed_on, reason: reason.trim() || null })), { ignoreDuplicates: keep })
      if (error) throw error
    },
    onSuccess: refresh,
  })
  const unmark = useMutation({
    mutationFn: async (dates: string[]) => {
      const { error } = await supabase.from('gym_closures').delete().in('closed_on', dates)
      if (error) throw error
    },
    onSuccess: refresh,
  })
  return { mark, unmark }
}

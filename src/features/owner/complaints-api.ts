import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

// "Action taken" on a complaint and the complainant's 1-5 rating of it. The database functions check who may write.

const key = (id: string) => ['complaint-action', id] as const

/** The action the owner wrote and the rating, readable by whoever can read the complaint (RLS). */
export function useComplaintAction(id: string) {
  return useQuery({
    queryKey: key(id),
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('complaints')
        .select('action_taken, action_taken_at, satisfaction_rating, satisfaction_note, rated_at')
        .eq('id', id)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

function useRefresh(id: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: key(id) }),
      queryClient.invalidateQueries({ queryKey: ['owner'] }),
      queryClient.invalidateQueries({ queryKey: ['member'] }),
    ])
}

/** Owner only. Saving a new action clears an earlier rating and tells the member. */
export function useSetComplaintAction(id: string) {
  const refresh = useRefresh(id)
  return useMutation({
    mutationFn: async (action: string) => {
      const { error } = await supabase.rpc('set_complaint_action', { p_complaint_id: id, p_action: action })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

/** Only the person who wrote the complaint, and only after an action is written. */
export function useRateComplaintAction(id: string) {
  const refresh = useRefresh(id)
  return useMutation({
    mutationFn: async ({ rating, note }: { rating: number; note: string }) => {
      const { error } = await supabase.rpc('rate_complaint_action', { p_complaint_id: id, p_rating: rating, p_note: note.trim() || undefined })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

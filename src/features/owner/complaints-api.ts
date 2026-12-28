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
      const row = () => supabase.from('complaints').select('action_taken, action_taken_at, satisfaction_rating, rated_at').eq('id', id).maybeSingle()
      // The rating note is for the writer and the desk only, so it comes from a function that checks who is asking.
      const call = supabase.rpc.bind(supabase) as unknown as (fn: string, a: Record<string, unknown>) => Promise<{ data: string | null; error: { code?: string } | null }>
      const [{ data, error }, note] = await Promise.all([row(), call('complaint_satisfaction_note', { p_complaint_id: id })])
      if (error) throw error
      if (!data) return data
      if (!note.error) return { ...data, satisfaction_note: note.data }
      if (note.error.code !== 'PGRST202') throw note.error
      // PGRST202: the database does not have the function yet (migration 20261227120000 not applied).
      const old = await supabase.from('complaints').select('satisfaction_note').eq('id', id).maybeSingle()
      if (old.error) throw old.error
      return { ...data, satisfaction_note: old.data?.satisfaction_note ?? null }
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

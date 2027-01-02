import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import type { Json } from '@/lib/supabase/database.types'

// Health profile. Row rules let only the member, the owner and the member's assigned trainer read it;
// save_health_profile decides what each of them may change.

export function useHealthProfile(memberId: string | undefined) {
  return useQuery({
    queryKey: ['health', memberId],
    enabled: !!memberId,
    queryFn: async () => {
      const { data, error } = await supabase.from('member_health_profiles').select('*').eq('user_id', memberId!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** self = the signed-in member saves their own (the server ignores the gym's test results then). */
export function useSaveHealth(memberId: string | undefined, self: boolean) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ data, consent = false }: { data: Record<string, unknown>; consent?: boolean }) => {
      const { error } = await supabase.rpc('save_health_profile', {
        p_data: data as Json,
        p_member: self ? undefined : memberId,
        p_consent: consent,
      })
      if (error) throw error
    },
    // The calorie target is worked out from these answers too.
    onSuccess: () => Promise.all([qc.invalidateQueries({ queryKey: ['health', memberId] }), qc.invalidateQueries({ queryKey: ['nutrition', 'target'] })]),
  })
}

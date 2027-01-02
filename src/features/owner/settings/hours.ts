import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase/client'

// ponytail: untyped until database.types.ts is generated again with opens_at and closes_at. Then this is just `supabase`.
const db = supabase as unknown as SupabaseClient
const KEY = ['owner', 'hours']

/** "HH:MM", India time. */
export type Hours = { opens_at: string; closes_at: string }

export function useOpeningHours() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<Hours> => {
      const { data, error } = await db.from('gym_public_profile').select('opens_at, closes_at').eq('id', 1).single()
      if (error) throw error
      return { opens_at: data.opens_at.slice(0, 5), closes_at: data.closes_at.slice(0, 5) }
    },
  })
}

export function useSaveOpeningHours() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (hours: Hours) => {
      // `single`: a row the policy hides is an error, not a silent nothing.
      const { error } = await db.from('gym_public_profile').update(hours).eq('id', 1).select('id').single()
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  })
}

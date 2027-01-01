import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { useUserId } from './api'

/** Workouts sent and not answered yet, for the numbers in the menu and on the tabs. */
export function useWorkoutsToAnswer(enabled = true) {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'workouts', 'to-answer'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from('workout_sessions').select('id, workout_confirmations(response)').eq('status', 'SUBMITTED').order('session_date', { ascending: false }).limit(50)
      if (error) throw error
      return data.filter((w) => !w.workout_confirmations.length).length
    },
  }).data
}

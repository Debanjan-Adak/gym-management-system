import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

// Reads and writes for the trainer area. Row-level rules decide what a trainer may do (their own clients only, drafts only
// editable until submitted); nothing here is a security boundary.

export function useMyClients() {
  return useQuery({
    queryKey: ['trainer', 'clients'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('trainer_my_clients')
      if (error) throw error
      return data
    },
  })
}

export type Exercise = { exercise_name: string; sets: string; reps: string; weight_kg: string }

export function useTrainerWorkouts() {
  return useQuery({
    queryKey: ['trainer', 'workouts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, title, session_date, status, trainer_notes, member_user_id, workout_exercises(id, exercise_order, exercise_name, sets, reps, weight_kg), workout_confirmations(response, member_comment)')
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw error
      return data
    },
  })
}

function useRefreshTrainer() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['trainer'] })
}

export type WorkoutInput = { linkId: string; memberId: string; title: string; date: string; notes: string; exercises: Exercise[]; submit: boolean }

const num = (s: string) => (s.trim() === '' ? null : Number(s))

/** Save a workout as a draft, or submit it straight away. Once submitted the exercises are locked. */
export function useCreateWorkout() {
  const refresh = useRefreshTrainer()
  return useMutation({
    mutationFn: async (v: WorkoutInput) => {
      const { data: auth } = await supabase.auth.getUser()
      const trainerId = auth.user?.id
      if (!trainerId) throw new Error('Not signed in')
      const { data: ws, error } = await supabase
        .from('workout_sessions')
        .insert({ trainer_client_id: v.linkId, trainer_user_id: trainerId, member_user_id: v.memberId, title: v.title, session_date: new Date(v.date).toISOString(), trainer_notes: v.notes || null, status: 'DRAFT' })
        .select('id')
        .single()
      if (error) throw error
      const rows = v.exercises.map((e, i) => ({
        workout_session_id: ws.id, exercise_order: i + 1, exercise_name: e.exercise_name.trim(), sets: num(e.sets), reps: e.reps.trim() || null, weight_kg: num(e.weight_kg),
      }))
      const { error: e2 } = await supabase.from('workout_exercises').insert(rows)
      if (e2) throw e2
      if (v.submit) {
        const { error: e3 } = await supabase.from('workout_sessions').update({ status: 'SUBMITTED' }).eq('id', ws.id)
        if (e3) throw e3
      }
    },
    onSuccess: refresh,
  })
}

export function useSubmitWorkout() {
  const refresh = useRefreshTrainer()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('workout_sessions').update({ status: 'SUBMITTED' }).eq('id', id)
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useAppointments() {
  return useQuery({
    queryKey: ['trainer', 'appointments'],
    queryFn: async () => {
      const since = new Date(Date.now() - 86_400_000).toISOString()
      const { data, error } = await supabase
        .from('training_appointments')
        .select('id, member_user_id, starts_at, ends_at, status, trainer_notes')
        .gte('starts_at', since)
        .order('starts_at')
        .limit(100)
      if (error) throw error
      return data
    },
  })
}

export function useAddAppointment() {
  const refresh = useRefreshTrainer()
  return useMutation({
    mutationFn: async ({ linkId, memberId, startsAt, minutes }: { linkId: string; memberId: string; startsAt: string; minutes: number }) => {
      const { data: auth } = await supabase.auth.getUser()
      const trainerId = auth.user?.id
      if (!trainerId) throw new Error('Not signed in')
      const start = new Date(startsAt)
      const { error } = await supabase.from('training_appointments').insert({
        trainer_client_id: linkId, trainer_user_id: trainerId, member_user_id: memberId,
        starts_at: start.toISOString(), ends_at: new Date(start.getTime() + minutes * 60_000).toISOString(), created_by: trainerId,
      })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useSetAppointmentStatus() {
  const refresh = useRefreshTrainer()
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'COMPLETED' | 'CANCELLED' | 'NO_SHOW' }) => {
      const { error } = await supabase.from('training_appointments').update({ status }).eq('id', id)
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

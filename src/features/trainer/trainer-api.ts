import { istStart } from '@/features/owner/ist'
import type { ExerciseRow } from './workout-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { toast } from '@/lib/toast'

// Reads and writes for the trainer area. Row-level rules decide what a trainer may do (their own clients only, drafts only
// editable until submitted); nothing here is a security boundary.

/** Which of these clients are checked in right now. Row-level rules let a trainer read only their own clients' visits. */
export function useClientsInside(clientIds: string[]) {
  return useQuery({
    queryKey: ['trainer', 'inside', clientIds],
    enabled: clientIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('attendance_sessions').select('member_user_id, check_in').eq('status', 'ACTIVE').in('member_user_id', clientIds).order('check_in', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

export function useMyClients() {
  return useQuery({
    queryKey: ['trainer', 'clients'],
    queryFn: async () => {
      // The photo and gender are extras: without them the list still shows, with initials.
      const [clients, faces] = await Promise.all([supabase.rpc('trainer_my_clients'), supabase.rpc('trainer_client_faces')])
      if (clients.error) throw clients.error
      const byId = new Map((faces.data ?? []).map((f) => [f.member_user_id, f]))
      return clients.data.map((c) => ({ ...c, avatar_path: byId.get(c.member_user_id)?.avatar_path ?? null, gender: byId.get(c.member_user_id)?.gender ?? null }))
    },
  })
}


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

export type WorkoutInput = {
  /** Null until the workout exists; set as soon as it does. */
  savedId: { current: string | null }
  /** Null for a draft that is not for anyone yet. */
  to: { linkId: string; memberId: string } | null; title: string; date: string; notes: string; exercises: ExerciseRow[]; submit: boolean
}

const num = (s: string) => (s.trim() === '' ? null : Number(s))

/** Save a workout as a draft, or submit it straight away. Once submitted the exercises are locked. */
/** Saves a new or existing draft, and sends it when `submit`. Every step can be repeated: a retry finishes the same workout. */
export function useSaveWorkout() {
  const refresh = useRefreshTrainer()
  return useMutation({
    mutationFn: async (v: WorkoutInput) => {
      const { data: auth } = await supabase.auth.getUser()
      const trainerId = auth.user?.id
      if (!trainerId) throw new Error('Not signed in')
      const head = { title: v.title, session_date: istStart(v.date), trainer_notes: v.notes || null }
      if (v.savedId.current) {
        const { error } = await supabase.from('workout_sessions').update(head).eq('id', v.savedId.current).select('id').single()
        if (error) throw error
      } else {
        const { data: ws, error } = await supabase
          .from('workout_sessions')
          .insert({ ...head, trainer_client_id: v.to?.linkId ?? null, trainer_user_id: trainerId, member_user_id: v.to?.memberId ?? null, status: 'DRAFT' })
          .select('id')
          .single()
        if (error) throw error
        v.savedId.current = ws.id
      }
      const id = v.savedId.current
      const rows = v.exercises.map((e, i) => ({
        workout_session_id: id, exercise_order: i + 1, exercise_name: e.exercise_name.trim(), sets: num(e.sets), reps: e.reps.trim() || null, weight_kg: num(e.weight_kg),
      }))
      const { error: e2 } = await supabase.from('workout_exercises').upsert(rows, { onConflict: 'workout_session_id,exercise_order' })
      if (e2) throw e2
      const { error: e3 } = await supabase.from('workout_exercises').delete().eq('workout_session_id', id).gt('exercise_order', rows.length)
      if (e3) throw e3
      if (v.submit) {
        const { error: e4 } = await supabase.from('workout_sessions').update({ status: 'SUBMITTED' }).eq('id', id)
        if (e4) throw e4
      }
    },
    // Not waited for: the same workout may be going to several people, one after another.
    onSettled: () => { void refresh() },
  })
}

/** The gym's shared exercise list. */
export function useExerciseCatalogue() {
  return useQuery({
    queryKey: ['exercise-catalogue'],
    staleTime: 3_600_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('exercises').select('name, muscle_group, unit').is('owner_user_id', null).order('muscle_group').order('name')
      if (error) throw error
      return data
    },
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

/** Deletes a draft that is not for anyone. The database refuses any other workout. */
export function useDeleteDraft() {
  const refresh = useRefreshTrainer()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('workout_sessions').delete().eq('id', id).is('member_user_id', null)
      if (error) throw error
    },
    onSettled: () => { void refresh() },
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

export function useSetAppointmentStatus() {
  const refresh = useRefreshTrainer()
  const qc = useQueryClient()
  const key = ['trainer', 'appointments']
  const put = (id: string, status: string) =>
    qc.setQueryData<{ id: string; status: string }[]>(key, (old) => old?.map((a) => (a.id === id ? { ...a, status } : a)))
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW' }) => {
      const { error } = await supabase.from('training_appointments').update({ status }).eq('id', id)
      if (error) throw error
    },
    // The row changes at once; a failed save puts its old status back and says so.
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: key })
      const before = qc.getQueryData<{ id: string; status: string }[]>(key)?.find((a) => a.id === id)?.status
      put(id, status)
      return { before }
    },
    onError: (_e, { id }, ctx) => {
      if (ctx?.before) put(id, ctx.before)
      toast({ tone: 'bad', title: 'Couldn’t update the session', body: 'Try again.' })
    },
    // Not waited for, so the message with Undo shows at once.
    onSettled: () => { void refresh() },
  })
}

/** Days the gym is closed (owner sets them), from a date onwards. */
export function useGymClosures(from: string, to: string) {
  return useQuery({
    queryKey: ['trainer', 'closures', from, to],
    queryFn: async () => {
      const { data, error } = await supabase.from('gym_closures').select('closed_on, reason').gte('closed_on', from).lte('closed_on', to)
      if (error) throw error
      return new Map(data.map((c) => [c.closed_on, c.reason]))
    },
  })
}

export type ScheduleResult = 'BOOKED' | 'PAST' | 'TOO_FAR' | 'ENDED' | 'CLOSED' | 'CLASH'

/** Book one client at one time on many days. The database checks each day and books the ones that are free. */
/** A new time for a session that has not started. The database tells the client when the start changes. */
export const CLASH = 'You already have a session at that time.'

export function useMoveSession() {
  const refresh = useRefreshTrainer()
  return useMutation({
    mutationFn: async (v: { id: string; startsAt: string; endsAt: string }) => {
      // Asked again here: the page holds only the next 100 sessions.
      const { data: clash, error: e1 } = await supabase.from('training_appointments').select('id').eq('status', 'SCHEDULED').neq('id', v.id).lt('starts_at', v.endsAt).gt('ends_at', v.startsAt).limit(1)
      if (e1) throw e1
      if (clash.length) throw new Error(CLASH)
      const { error } = await supabase.from('training_appointments').update({ starts_at: v.startsAt, ends_at: v.endsAt }).eq('id', v.id).eq('status', 'SCHEDULED').select('id').single()
      if (error) throw error
    },
    onSuccess: () => { void refresh() },
  })
}

export function useScheduleSessions() {
  const refresh = useRefreshTrainer()
  return useMutation({
    mutationFn: async (v: { linkId: string; days: string[]; start: string; minutes: number }) => {
      const { data, error } = await supabase.rpc('trainer_schedule_sessions', { p_link_id: v.linkId, p_days: v.days, p_start: v.start, p_minutes: v.minutes })
      if (error) throw error
      return data as { day: string; result: ScheduleResult }[]
    },
    onSuccess: refresh,
  })
}

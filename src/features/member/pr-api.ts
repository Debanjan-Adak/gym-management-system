import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { useUserId } from './api'

export type Unit = 'WEIGHT_REPS' | 'TIME' | 'DISTANCE'
export type Exercise = { id: string; name: string; muscle_group: string | null; unit: Unit; owner_user_id: string | null }
export type Pr = { id: string; exercise_id: string; weight_kg: number | null; reps: number | null; duration_seconds: number | null; distance_m: number | null; achieved_on: string; note: string | null; /** In this record's own measure. */ goal: number | null }
export type Suggestion = { name: string; muscle_group: string | null; unit: Unit; exercise_id: string | null }

export const UNIT_LABEL: Record<Unit, string> = { WEIGHT_REPS: 'Weight and reps', TIME: 'Time', DISTANCE: 'Distance' }

export function formatPr(unit: Unit, p: Pick<Pr, 'weight_kg' | 'reps' | 'duration_seconds' | 'distance_m'>) {
  if (unit === 'TIME') {
    const s = p.duration_seconds ?? 0
    return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`
  }
  if (unit === 'DISTANCE') {
    const m = p.distance_m ?? 0
    return m >= 1000 ? `${+(m / 1000).toFixed(2)} km` : `${m} m`
  }
  const w = p.weight_kg ? `${p.weight_kg} kg` : 'Bodyweight'
  return p.reps ? `${w} × ${p.reps}` : w
}

/** Higher is better in every unit; for weight and reps the weight counts first, then the reps. */
export const score = (unit: Unit, p: Pick<Pr, 'weight_kg' | 'reps' | 'duration_seconds' | 'distance_m'>) =>
  unit === 'TIME' ? (p.duration_seconds ?? 0) : unit === 'DISTANCE' ? (p.distance_m ?? 0) : (p.weight_kg ?? 0) * 1000 + (p.reps ?? 0)

export function useMyPrs() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'prs'],
    queryFn: async () => {
      const [ex, prs] = await Promise.all([
        supabase.from('exercises').select('id, name, muscle_group, unit, owner_user_id').order('name').limit(500),
        supabase.from('exercise_prs').select('id, exercise_id, weight_kg, reps, duration_seconds, distance_m, achieved_on, note, goal').eq('member_user_id', userId)
          .order('achieved_on', { ascending: false }).order('created_at', { ascending: false }).limit(1000),
      ])
      if (ex.error) throw ex.error
      if (prs.error) throw prs.error
      const byId = new Map((ex.data as Exercise[]).map((e) => [e.id, e]))
      const groups = new Map<string, { exercise: Exercise; prs: Pr[] }>()
      for (const p of prs.data as Pr[]) {
        const exercise = byId.get(p.exercise_id)
        if (!exercise) continue
        const g = groups.get(exercise.id) ?? { exercise, prs: [] }
        g.prs.push(p)
        groups.set(exercise.id, g)
      }
      // The member's own exercises show even before a PR is logged; shared ones only once they have one.
      for (const e of ex.data as Exercise[]) if (e.owner_user_id === userId && !groups.has(e.id)) groups.set(e.id, { exercise: e, prs: [] })
      return [...groups.values()]
        .map((g) => ({ ...g, best: g.prs.length ? g.prs.reduce((a, b) => (score(g.exercise.unit, b) > score(g.exercise.unit, a) ? b : a)) : null }))
        .sort((a, b) => a.exercise.name.localeCompare(b.exercise.name))
    },
  })
}
export type ExerciseGroup = NonNullable<ReturnType<typeof useMyPrs>['data']>[number]

/** Suggestions for what the member typed: the exercise-search function (AI when available, plain search otherwise). */
export function useExerciseSearch() {
  return useMutation({
    mutationFn: async (query: string) => {
      const { data, error } = await supabase.functions.invoke('exercise-search', { body: { query } })
      if (error || !data?.success) throw new Error(data?.error ?? 'Search failed. Try again.')
      return data as { source: 'ai' | 'search'; note?: string; items: Suggestion[] }
    },
  })
}

export type PrInput = { weight_kg: number | null; reps: number | null; duration_seconds: number | null; distance_m: number | null; achieved_on: string; note: string | null }

export function usePrActions() {
  const userId = useUserId()
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: ['member', userId, 'prs'] })
  return {
    /** Adds the exercise to the member's own list when it is a new name, then logs the first PR if given. */
    add: useMutation({
      mutationFn: async ({ exercise, pr }: { exercise: Suggestion; pr: PrInput | null }) => {
        let id = exercise.exercise_id
        if (!id) {
          const { data, error } = await supabase.from('exercises')
            .insert({ owner_user_id: userId, name: exercise.name.trim(), muscle_group: exercise.muscle_group, unit: exercise.unit }).select('id').single()
          if (error) {
            if (error.code !== '23505') throw error
            const { data: hit, error: e2 } = await supabase.from('exercises').select('id').ilike('name', exercise.name.trim()).limit(1).single()
            if (e2) throw e2
            id = hit.id
          } else id = data.id
        }
        if (pr) {
          const { error } = await supabase.from('exercise_prs').insert({ exercise_id: id!, member_user_id: userId, ...pr })
          if (error) throw error
        }
      },
      onSuccess: done,
    }),
    log: useMutation({
      mutationFn: async ({ exerciseId, pr }: { exerciseId: string; pr: PrInput }) => {
        const { error } = await supabase.from('exercise_prs').insert({ exercise_id: exerciseId, member_user_id: userId, ...pr })
        if (error) throw error
      },
      onSuccess: done,
    }),
    edit: useMutation({
      mutationFn: async ({ id, pr }: { id: string; pr: PrInput }) => {
        const { error } = await supabase.from('exercise_prs').update(pr).eq('id', id).eq('member_user_id', userId)
        if (error) throw error
      },
      onSuccess: done,
    }),
    /** One goal for each exercise, kept on its best record. Null takes it away. */
    setGoal: useMutation({
      mutationFn: async ({ best, goal }: { best: Pr; goal: number | null }) => {
        const mine = () => supabase.from('exercise_prs')
        const { error } = await mine().update({ goal }).eq('id', best.id).eq('member_user_id', userId)
        if (error) throw error
        const { error: e2 } = await mine().update({ goal: null }).eq('exercise_id', best.exercise_id).eq('member_user_id', userId).neq('id', best.id).not('goal', 'is', null)
        if (e2) throw e2
      },
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase.from('exercise_prs').delete().eq('id', id).eq('member_user_id', userId)
        if (error) throw error
      },
      onSuccess: done,
    }),
  }
}

export type LeaderRow = { rank: number; display_name: string; streak_days: number; is_me: boolean }
export function useLeaderboard(limit = 10) {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'leaderboard', limit],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('member_streak_leaderboard', { p_limit: limit })
      if (error) throw error
      return data as LeaderRow[]
    },
  })
}

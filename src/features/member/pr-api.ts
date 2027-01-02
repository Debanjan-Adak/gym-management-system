import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { optimistic, patch } from '@/lib/optimistic'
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

/** Every exercise this member can pick: the shared list and their own. */
export function useExercises() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'exercises'],
    queryFn: async () => {
      const { data, error } = await supabase.from('exercises').select('id, name, muscle_group, unit, owner_user_id').order('name').limit(500)
      if (error) throw error
      return data as Exercise[]
    },
  })
}

export type PrInput = { weight_kg: number | null; reps: number | null; duration_seconds: number | null; distance_m: number | null; achieved_on: string; note: string | null }

/** The records with the picked ones changed, and each exercise's best worked out again. */
const changeIn = (groups: ExerciseGroup[], is: (p: Pr) => boolean, to: (p: Pr) => Pr) => groups.map((g) => {
  if (!g.prs.some(is)) return g
  const prs = g.prs.map((p) => (is(p) ? to(p) : p))
  return { ...g, prs, best: prs.reduce((a, b) => (score(g.exercise.unit, b) > score(g.exercise.unit, a) ? b : a)) }
})

export function usePrActions() {
  const userId = useUserId()
  const qc = useQueryClient()
  const done = () => Promise.all([qc.invalidateQueries({ queryKey: ['member', userId, 'prs'] }), qc.invalidateQueries({ queryKey: ['member', userId, 'exercises'] })])
  /** The exercise's id. A new name goes on the member's own list first. */
  const idOf = async (exercise: Suggestion) => {
    if (exercise.exercise_id) return exercise.exercise_id
    const name = exercise.name.trim()
    const { data, error } = await supabase.from('exercises').insert({ owner_user_id: userId, name, muscle_group: exercise.muscle_group, unit: exercise.unit }).select('id').single()
    if (!error) return data.id
    if (error.code !== '23505') throw error
    const { data: hit, error: e2 } = await supabase.from('exercises').select('id').ilike('name', name).limit(1).single()
    if (e2) throw e2
    return hit.id
  }
  return {
    /** Logs one or several records together: all of them are saved, or none. */
    addMany: useMutation({
      mutationFn: async (list: { exercise: Suggestion; pr: PrInput }[]) => {
        const ids = await Promise.all(list.map((x) => idOf(x.exercise)))
        const { error } = await supabase.from('exercise_prs').insert(list.map((x, i) => ({ exercise_id: ids[i], member_user_id: userId, ...x.pr })))
        if (error) throw error
      },
      onSuccess: () => { void done() },
    }),
    // A changed record and a new goal show at once.
    edit: useMutation(optimistic(qc, {
      mutationFn: async ({ id, pr }: { id: string; pr: PrInput }) => {
        const { error } = await supabase.from('exercise_prs').update(pr).eq('id', id).eq('member_user_id', userId)
        if (error) throw error
      },
      patches: [patch<ExerciseGroup[], { id: string; pr: PrInput }>(['member', userId, 'prs'], (old, v) => changeIn(old, (p) => p.id === v.id, (p) => ({ ...p, ...v.pr })))],
      failed: 'Your record was not saved',
      also: [['member', userId, 'exercises']],
    })),
    /** One goal for each exercise, kept on its best record. Null takes it away. */
    setGoal: useMutation(optimistic(qc, {
      mutationFn: async ({ best, goal }: { best: Pr; goal: number | null }) => {
        const mine = () => supabase.from('exercise_prs')
        const { error } = await mine().update({ goal }).eq('id', best.id).eq('member_user_id', userId)
        if (error) throw error
        const { error: e2 } = await mine().update({ goal: null }).eq('exercise_id', best.exercise_id).eq('member_user_id', userId).neq('id', best.id).not('goal', 'is', null)
        if (e2) throw e2
      },
      patches: [patch<ExerciseGroup[], { best: Pr; goal: number | null }>(['member', userId, 'prs'], (old, v) => changeIn(old, (p) => p.exercise_id === v.best.exercise_id, (p) => ({ ...p, goal: p.id === v.best.id ? v.goal : null })))],
      failed: 'Your goal was not saved',
    })),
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

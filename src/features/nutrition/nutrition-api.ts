import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { plain } from '@/lib/plain-error'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/features/auth/AuthProvider'
import { useDebounced } from '@/lib/useDebounced'
import type { Database } from '@/lib/supabase/database.types'

// Food log and the gym's food table. Values in `foods` are per 100 g; a logged item's nutrients are grams / 100 × that.
// Members manage only their own log (RLS); the owner maintains the food table.

export type Food = Database['public']['Tables']['foods']['Row']
export type Meal = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK'
export const MEALS: { id: Meal; label: string }[] = [
  { id: 'BREAKFAST', label: 'Breakfast' }, { id: 'LUNCH', label: 'Lunch' }, { id: 'DINNER', label: 'Dinner' }, { id: 'SNACK', label: 'Snacks' },
]

export type Nutrients = { kcal: number; protein_g: number; carbs_g: number; fat_g: number }
export const ZERO: Nutrients = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
export const nutrientsOf = (f: Pick<Food, 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'>, grams: number): Nutrients => {
  const k = grams / 100
  return { kcal: Number(f.kcal) * k, protein_g: Number(f.protein_g) * k, carbs_g: Number(f.carbs_g) * k, fat_g: Number(f.fat_g) * k }
}
export const add = (a: Nutrients, b: Nutrients): Nutrients => ({
  kcal: a.kcal + b.kcal, protein_g: a.protein_g + b.protein_g, carbs_g: a.carbs_g + b.carbs_g, fat_g: a.fat_g + b.fat_g,
})

/** Active foods whose name has every typed word, in any order, or whose alias is the text (case-insensitive), best matches first. */
export function useFoodSearch(text: string) {
  const typed = text.trim()
  const q = useDebounced(typed)
  const query = useQuery({
    queryKey: ['foods', 'search', q.toLowerCase()],
    enabled: q.length >= 2,
    staleTime: 5 * 60 * 1000,
    placeholderData: keepPreviousData, // old matches stay on screen while the next ones load
    queryFn: async ({ signal }) => {
      let find = supabase.from('foods').select('*').eq('is_active', true)
      for (const word of q.replace(/[%_,()]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 5)) find = find.ilike('name', `%${word}%`)
      // More than are shown, so a name that starts with the text is not cut off by the alphabet.
      const { data, error } = await find.order('name').limit(100).abortSignal(signal)
      if (error) throw error
      // Aliases ("chapati" for roti) are matched here, on the small active list.
      const { data: byAlias } = await supabase.from('foods').select('*').eq('is_active', true).contains('aliases', [q.toLowerCase()]).limit(4).abortSignal(signal)
      const seen = new Set(data.map((f) => f.id))
      const all = [...data, ...(byAlias ?? []).filter((f) => !seen.has(f.id))]
      const starts = (f: Food) => (f.name.toLowerCase().startsWith(q.toLowerCase()) ? 0 : 1)
      return all.sort((a, b) => starts(a) - starts(b)).slice(0, 20)
    },
  })
  // `stale`: what is showing does not yet answer what is typed.
  return { ...query, stale: typed !== q || query.isPlaceholderData }
}

/** The foods this member logged last, newest first, for one-tap adding. */
export function useRecentFoods(on: boolean) {
  const userId = useAuth().session?.user.id
  return useQuery({
    queryKey: ['nutrition', 'recent', userId],
    enabled: on && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('nutrition_entries').select('foods(*)').eq('member_user_id', userId!).order('created_at', { ascending: false }).limit(60)
      if (error) throw error
      return [...new Map(data.flatMap((r) => (r.foods?.is_active ? [[r.foods.id, r.foods] as const] : []))).values()].slice(0, 6)
    },
  })
}

export function useDayLog(day: string) {
  return useQuery({
    queryKey: ['nutrition', 'day', day],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('nutrition_entries')
        .select('id, meal, grams, created_at, foods(id, name, kcal, protein_g, carbs_g, fat_g)')
        .eq('eaten_on', day)
        .order('created_at')
      if (error) throw error
      return data
    },
  })
}

export function useLogActions(day: string) {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: ['nutrition'] })
  const addEntry = useMutation({
    mutationFn: async (v: { meal: Meal; food_id: string; grams: number }) => {
      const { error } = await supabase.from('nutrition_entries').insert({ ...v, eaten_on: day })
      if (error) throw error
    },
    onSuccess: () => { void refresh() }, // saved is saved: the window does not wait for the numbers to load again
  })
  const dayKey = ['nutrition', 'day', day]
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('nutrition_entries').delete().eq('id', id)
      if (error) throw error
    },
    // The row leaves the day at once; a failed delete brings it back (the page shows `remove.isError`).
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: dayKey })
      const before = qc.getQueryData<{ id: string }[]>(dayKey)
      qc.setQueryData<{ id: string }[]>(dayKey, (old) => old?.filter((r) => r.id !== id))
      return { before, key: dayKey } // the day shown may have changed by the time a failure comes back
    },
    onError: (_e, _id, ctx) => { if (ctx?.before) qc.setQueryData(ctx.key, ctx.before) },
    onSettled: refresh,
  })
  const addMany = useMutation({
    mutationFn: async (v: { meal: Meal; food_id: string; grams: number }[]) => {
      const { error } = await supabase.from('nutrition_entries').insert(v.map((x) => ({ ...x, eaten_on: day })))
      if (error) throw error
    },
    onSuccess: () => { void refresh() }, // saved is saved: the window does not wait for the numbers to load again
  })
  return { addEntry, addMany, remove }
}

export type Found = { asked: string; grams: number; food: Food | null; alternatives: Food[] }

/** Describe a meal in words; the food-finder function names each food with a weight and matches it to the food list. */
export function useFoodFinder() {
  return useMutation({
    mutationFn: async (text: string) => {
      const { data, error } = await supabase.functions.invoke('food-finder', { body: { text } })
      if (error) {
        // invoke drops the body on a non-2xx answer; the response is still on the error.
        const res = (error as { context?: Response }).context
        if (res?.status === 429) throw new Error('No meal searches left today.')
      }
      if (error || !data?.success) throw new Error(plain(data?.error, 'Couldn’t search. Try again.'))
      return data.items as Found[]
    },
  })
}

// ---- Owner: the food table ---------------------------------------------------------------------------------------

export function useAllFoods() {
  return useQuery({
    queryKey: ['foods', 'all'],
    queryFn: async () => {
      const { data, error } = await supabase.from('foods').select('*').order('name')
      if (error) throw error
      return data
    },
  })
}

export type FoodInput = Pick<Food, 'name' | 'aliases' | 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'fibre_g' | 'is_active'> & Partial<Pick<Food, 'serving_label' | 'serving_g'>>

export function useSaveFood() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, v }: { id?: string; v: FoodInput }) => {
      const { error } = id
        ? await supabase.from('foods').update({ ...v, updated_at: new Date().toISOString() }).eq('id', id)
        : await supabase.from('foods').insert(v)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['foods'] }),
  })
}

// ---- Daily target (the calculator) ------------------------------------------------------------------------------

export type Target = { kcal: number; protein_g: number; carbs_g: number; fat_g: number; bmr: number; tdee: number; goal: 'lose' | 'gain' | 'hold' }

/** Mifflin-St Jeor resting need, scaled by daily activity, then moved by the goal. An estimate, not medical advice. */
export function computeTarget(v: { gender: string | null; age: number; heightCm: number; weightKg: number; activity: string | null; goals: string[] }): Target {
  const sex = v.gender === 'MALE' ? 5 : v.gender === 'FEMALE' ? -161 : -78
  const bmr = 10 * v.weightKg + 6.25 * v.heightCm - 5 * v.age + sex
  // 1.3 puts the ICMR-NIN 2020 reference man (65 kg) and woman (55 kg) on its sedentary 2,110 and 1,660 kcal.
  const factor = v.activity === 'ACTIVE' ? 1.725 : v.activity === 'MODERATE' ? 1.55 : 1.3
  const tdee = bmr * factor
  const m2 = (v.heightCm / 100) ** 2
  const lose = v.goals.includes('FAT_LOSS')
  const gain = v.goals.includes('MUSCLE_GAIN') || v.goals.includes('WEIGHT_GAIN')
  let goal: Target['goal'] = lose && !gain ? 'lose' : gain && !lose ? 'gain' : 'hold'
  if (goal === 'lose' && (v.weightKg / m2 < 18.5 || v.age < 18)) goal = 'hold' // no deficit for the underweight or under 18
  // The floor never lifts a small person above what they burn.
  const floor = Math.min(v.gender === 'MALE' ? 1500 : 1200, tdee)
  const kcal = Math.round(goal === 'lose' ? Math.max(floor, tdee - 500) : tdee + (goal === 'gain' ? 300 : 0))
  // Above BMI 25 only a quarter of the extra weight counts towards protein.
  const refKg = Math.min(v.weightKg, 25 * m2 + 0.25 * (v.weightKg - 25 * m2))
  const protein_g = Math.round(refKg * (goal === 'lose' ? 2 : 1.8))
  const fat_g = Math.round((kcal * 0.25) / 9)
  const carbs_g = Math.max(0, Math.round((kcal - protein_g * 4 - fat_g * 9) / 4))
  return { kcal, protein_g, carbs_g, fat_g, bmr: Math.round(bmr), tdee: Math.round(tdee), goal }
}

/** The signed-in member's target from their own health profile; `missing` names what the calculator still needs. */
export function useMyTarget(userId: string) {
  return useQuery({
    queryKey: ['nutrition', 'target', userId],
    queryFn: async () => {
      const [p, h] = await Promise.all([
        supabase.from('profiles').select('gender, date_of_birth').eq('id', userId).maybeSingle(),
        supabase.from('member_health_profiles').select('height_cm, weight_kg, activity, goals').eq('user_id', userId).maybeSingle(),
      ])
      if (p.error) throw p.error
      if (h.error) throw h.error
      const missing: string[] = []
      if (!p.data?.date_of_birth) missing.push('date of birth')
      if (!h.data?.height_cm) missing.push('height')
      if (!h.data?.weight_kg) missing.push('weight')
      if (missing.length) return { target: null as Target | null, missing }
      const dob = new Date(p.data!.date_of_birth as string)
      const age = Math.floor((Date.now() - dob.getTime()) / (365.25 * 86_400_000))
      const goals = Array.isArray(h.data!.goals) ? (h.data!.goals as string[]) : []
      const target = computeTarget({ gender: p.data!.gender ?? null, age, heightCm: Number(h.data!.height_cm), weightKg: Number(h.data!.weight_kg), activity: (h.data!.activity as string | null) ?? null, goals })
      return { target, missing }
    },
  })
}

/** Every logged item between two days (inclusive), for the week and month views. */
export function useRangeLog(from: string, to: string) {
  return useQuery({
    queryKey: ['nutrition', 'range', from, to],
    queryFn: async () => {
      // The API returns at most 1000 rows a call: read pages of 1000 until one comes back short.
      const PAGE = 1000
      const rows = []
      for (let at = 0; ; at += PAGE) {
        const { data, error } = await supabase
          .from('nutrition_entries')
          .select('eaten_on, grams, foods(kcal, protein_g, carbs_g, fat_g)')
          .gte('eaten_on', from).lte('eaten_on', to)
          .order('id')
          .range(at, at + PAGE - 1)
        if (error) throw error
        rows.push(...data)
        if (data.length < PAGE) return rows
      }
    },
  })
}

// ---- Owner: starter food list ------------------------------------------------------------------------------------

/** Loads the bundled Indian Nutrient Databank list (per 100 g) in batches; names already in the table are skipped. */
export function useLoadStarterFoods() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const list = (await import('./starter-foods.json')).default as [string, number, number, number, number, number, string | null, number | null][]
      const rows = list
        .filter(([name]) => name.length <= 80)
        .map(([name, kcal, p, c, f, fi, sl, sg]) => ({ name, serving_label: sl, serving_g: sg, kcal: Math.min(900, kcal), protein_g: Math.min(100, p), carbs_g: Math.min(100, c), fat_g: Math.min(100, f), fibre_g: Math.min(100, fi), aliases: [] as string[], is_active: true }))
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await supabase.from('foods').upsert(rows.slice(i, i + 200), { onConflict: 'name', ignoreDuplicates: true })
        if (error) throw error
      }
      return rows.length
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['foods'] }),
  })
}

/** Ways to say how much: grams, the food's own serving, or a kitchen spoon or cup (about 5 g, 15 g and 240 g of a
 *  water-like food; heavier or lighter foods are better in grams or their own serving). */
export const HOUSEHOLD = [
  { id: 'tsp', label: 'tsp', g: 5 },
  { id: 'tbsp', label: 'tbsp', g: 15 },
  { id: 'cup', label: 'cup', g: 240 },
] as const
export type UnitId = 'g' | 'serving' | (typeof HOUSEHOLD)[number]['id']
export const unitsFor = (f: Pick<Food, 'serving_g' | 'serving_label'> | null): { id: UnitId; label: string; g: number }[] => [
  { id: 'g', label: 'grams', g: 1 },
  ...(f?.serving_g ? [{ id: 'serving' as const, label: (f.serving_label ?? '1 serving').replace(/^1\s+/, ''), g: Number(f.serving_g) }] : []),
  ...HOUSEHOLD.map((h) => ({ id: h.id, label: h.label, g: h.g })),
]

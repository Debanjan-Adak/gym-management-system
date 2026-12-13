import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { callFunction } from '@/lib/supabase/functions'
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

/** Active foods whose name or alias contains the text (case-insensitive), best matches first. */
export function useFoodSearch(text: string) {
  const q = text.trim()
  return useQuery({
    queryKey: ['foods', 'search', q.toLowerCase()],
    enabled: q.length >= 2,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const like = `%${q.replace(/[%_,()]/g, ' ')}%`
      const { data, error } = await supabase.from('foods').select('*').eq('is_active', true).ilike('name', like).order('name').limit(8)
      if (error) throw error
      // Aliases ("chapati" for roti) are matched here, on the small active list.
      const { data: byAlias } = await supabase.from('foods').select('*').eq('is_active', true).contains('aliases', [q.toLowerCase()]).limit(4)
      const seen = new Set(data.map((f) => f.id))
      const all = [...data, ...(byAlias ?? []).filter((f) => !seen.has(f.id))]
      const starts = (f: Food) => (f.name.toLowerCase().startsWith(q.toLowerCase()) ? 0 : 1)
      return all.sort((a, b) => starts(a) - starts(b)).slice(0, 8)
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
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('nutrition_entries').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: refresh,
  })
  return { addEntry, remove }
}

export type NutritionReport = { summary: string; observations: string[]; suggestions: string[]; see_doctor: boolean }

export function useLatestReport() {
  return useQuery({
    queryKey: ['nutrition', 'report'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ai_reports')
        .select('id, period_start, period_end, report_data, created_at')
        .eq('report_type', 'NUTRITION_REPORT')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data ? { ...data, report: data.report_data as unknown as NutritionReport } : null
    },
  })
}

export function useMakeReport() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (days: 1 | 7) => {
      const { data } = await callFunction<{ success: boolean; error?: string; data?: NutritionReport }>('markr-ai', {
        asUser: true, body: { task: 'nutrition_report', params: { days } },
      })
      if (!data.success || !data.data) throw new Error(data.error ?? 'markr. Intelligence could not answer. Try again.')
      return data.data
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nutrition', 'report'] }),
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

export type FoodInput = Pick<Food, 'name' | 'aliases' | 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g' | 'fibre_g' | 'is_active'>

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

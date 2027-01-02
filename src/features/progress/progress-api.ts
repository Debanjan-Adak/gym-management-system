import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/features/auth/AuthProvider'
import type { Database } from '@/lib/supabase/database.types'

// Body measurements. Row-level rules decide who can read (the member, their assigned trainer, owner and front desk);
// writes go through log_measurement, which also enforces the member's weekly/monthly limits.

export type Measurement = Database['public']['Tables']['body_measurements']['Row']
export type ParamKey = 'weight_kg' | 'bicep_cm' | 'leg_cm' | 'mid_abs_cm' | 'waist_cm' | 'chest_cm'

/** Ranges match the database checks. */
export const PARAMS: { key: ParamKey; label: string; unit: 'kg' | 'cm'; min: number; max: number }[] = [
  { key: 'weight_kg', label: 'Body weight', unit: 'kg', min: 20, max: 300 },
  { key: 'bicep_cm', label: 'Bicep', unit: 'cm', min: 10, max: 80 },
  { key: 'leg_cm', label: 'Leg (thigh)', unit: 'cm', min: 20, max: 120 },
  { key: 'mid_abs_cm', label: 'Mid abs', unit: 'cm', min: 40, max: 250 },
  { key: 'waist_cm', label: 'Waist', unit: 'cm', min: 40, max: 250 },
  { key: 'chest_cm', label: 'Chest', unit: 'cm', min: 50, max: 250 },
]
const dayFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
/** '2026-11-23' -> '23 Nov' */
export const shortDay = (date: string) => dayFmt.format(new Date(`${date}T00:00:00Z`))

export const TAPE: ParamKey[] = ['bicep_cm', 'leg_cm', 'mid_abs_cm', 'waist_cm', 'chest_cm']

export function useMeasurements(memberId: string | undefined) {
  return useQuery({
    queryKey: ['progress', memberId],
    enabled: !!memberId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('body_measurements')
        .select('*')
        .eq('member_user_id', memberId!)
        .order('measured_on')
        .order('created_at')
      if (error) throw error
      return data
    },
  })
}

export type MeasurementInput = Partial<Record<ParamKey, number>>

/** memberId undefined = the signed-in member logs their own. */
export function useLogMeasurement(memberId: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ self, values }: { self: boolean; values: MeasurementInput }) => {
      const { error } = await supabase.rpc('log_measurement', {
        p_member_id: self ? undefined : memberId,
        p_weight_kg: values.weight_kg,
        p_bicep_cm: values.bicep_cm,
        p_leg_cm: values.leg_cm,
        p_mid_abs_cm: values.mid_abs_cm,
        p_waist_cm: values.waist_cm,
        p_chest_cm: values.chest_cm,
      })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['progress', memberId] }),
  })
}

export function useShareTransformation() {
  const userId = useAuth().session?.user.id
  return useQuery({
    queryKey: ['progress', 'share', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('share_transformation').eq('id', userId!).maybeSingle()
      if (error) throw error
      return data?.share_transformation ?? false
    },
  })
}

export function useSetShareTransformation() {
  const qc = useQueryClient()
  const userId = useAuth().session?.user.id
  const key = ['progress', 'share', userId]
  return useMutation({
    // One after another, so quick taps end where the last one left the switch.
    scope: { id: 'share-transformation' },
    mutationFn: async (on: boolean) => {
      const { error } = await supabase.rpc('set_share_transformation', { p_on: on })
      if (error) throw error
    },
    // The switch moves at once and goes back if the save fails.
    onMutate: async (on) => {
      await qc.cancelQueries({ queryKey: key })
      qc.setQueryData(key, on)
    },
    onError: (_e, on) => { qc.setQueryData(key, !on) },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  })
}

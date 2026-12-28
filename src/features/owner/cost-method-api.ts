import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import type { Method } from './MethodField'
import type { CostInput } from './people-api'

/** The payment method of each of a machine's costs, by cost id. */
export function useCostMethods(equipmentId: string) {
  return useQuery({
    queryKey: ['owner', 'equipment-cost-methods', equipmentId],
    queryFn: async () => {
      const { data, error } = await supabase.from('equipment_costs').select('id, payment_method').eq('equipment_id', equipmentId)
      if (error) throw error
      return new Map(data.map((c) => [c.id, c.payment_method]))
    },
  })
}

/** Adds a cost, or changes the one with `id`, with how it was paid. */
export function useSaveCostWithMethod(equipmentId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, method, ...v }: CostInput & { id?: string; method?: Method }) => {
      const args = { p_kind: v.kind, p_amount: v.amount, p_incurred_on: v.date, p_note: v.note, p_method: method }
      const { error } = id
        ? await supabase.rpc('update_equipment_cost', { p_cost_id: id, ...args })
        : await supabase.rpc('add_equipment_cost', { p_equipment_id: equipmentId, ...args })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['owner'] }),
  })
}

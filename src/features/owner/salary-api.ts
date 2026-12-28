import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'

type Method = Database['public']['Enums']['payment_method']

export function useSalaryPayment(userId: string, month: string) {
  return useQuery({
    queryKey: ['owner', 'salary', userId, month],
    queryFn: async () => {
      const { data, error } = await supabase.from('staff_salary_payments').select('id, amount, payment_method, paid_on').eq('user_id', userId).eq('month', month).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** Which expense rows are salary payments, and whose. Those are changed on the salary page only. */
export function useSalaryExpenses() {
  return useQuery({
    queryKey: ['owner', 'salary-expenses'],
    queryFn: async () => {
      const { data, error } = await supabase.from('staff_salary_payments').select('expense_id, user_id, month')
      if (error) throw error
      return new Map(data.map((p) => [p.expense_id, p]))
    },
  })
}

export function useSalaryWrites() {
  const qc = useQueryClient()
  const onSuccess = () => qc.invalidateQueries({ queryKey: ['owner'] })
  const pay = useMutation({
    mutationFn: async (v: { userId: string; month: string; amount: number; method: Method; paidOn: string }) => {
      const { error } = await supabase.rpc('owner_pay_salary', { p_user: v.userId, p_month: v.month, p_amount: v.amount, p_method: v.method, p_paid_on: v.paidOn })
      if (error) throw error
    },
    onSuccess,
  })
  const undo = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('owner_undo_salary_payment', { p_id: id })
      if (error) throw error
    },
    onSuccess,
  })
  return { pay, undo }
}

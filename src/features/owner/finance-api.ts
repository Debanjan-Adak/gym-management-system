import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'
import { fetchAll } from '@/lib/supabase/fetchAll'
import { addDays, istStart } from './ist'
import type { Every, Step } from './finance/recurring'

// Owner money and report reads. The database functions refuse anyone who is not an active owner;
// nothing here is a security boundary. All dates are Indian dates ('YYYY-MM-DD').

export type Range = { from: string; to: string }

const num = (v: unknown) => Number(v ?? 0)

/** Money in and out for a date range: collected, refunds, equipment and other expenses, net. */
export function useFinanceSummary({ from, to }: Range) {
  return useQuery({
    queryKey: ['owner', 'finance-summary', from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_finance_summary', { p_from: from, p_to: to })
      if (error) throw error
      const r = data[0]
      return {
        collected: num(r?.collected),
        refunds: num(r?.refunds),
        equipment: num(r?.equipment_expenses),
        other: num(r?.other_expenses),
        net: num(r?.net),
        payments: r?.payments ?? 0,
      }
    },
  })
}

/** The last N months, oldest first. `target` is the revenue target in force that month (carried forward), or null. */
export function useFinanceMonthly(months = 12) {
  return useQuery({
    queryKey: ['owner', 'finance-monthly', months],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_finance_monthly', { p_months: months })
      if (error) throw error
      return data.map((m) => ({
        month: m.month,
        collected: num(m.collected),
        refunds: num(m.refunds),
        expenses: num(m.expenses),
        net: num(m.net),
        target: m.target === null ? null : num(m.target),
      }))
    },
  })
}

export type ExpenseSource = 'EXPENSE' | 'EQUIPMENT_COST' | 'REPAIR'

/** General expenses plus equipment costs and repair costs in a range, newest first. Only EXPENSE rows are edited here. */
export function useExpenseList({ from, to }: Range, enabled = true) {
  return useQuery({
    queryKey: ['owner', 'expense-list', from, to],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_expense_list', { p_from: from, p_to: to })
      if (error) throw error
      return data.map((e) => ({ ...e, source: e.source as ExpenseSource, amount: num(e.amount) }))
    },
  })
}
export type ExpenseRow = NonNullable<ReturnType<typeof useExpenseList>['data']>[number]

/** Payments made in a range (by payment time, or record time while not yet paid), newest first. */
export function usePaymentsInRange({ from, to }: Range, enabled = true) {
  return useQuery({
    queryKey: ['owner', 'payments-range', from, to],
    enabled,
    queryFn: async () => {
      const a = istStart(from)
      const b = istStart(addDays(to, 1))
      return fetchAll((x, y) =>
        supabase
          .from('payments')
          .select('id, member_user_id, amount, payment_method, status, paid_at, created_at, provider_reference')
          .or(`and(paid_at.gte.${a},paid_at.lt.${b}),and(paid_at.is.null,created_at.gte.${a},created_at.lt.${b})`)
          .order('created_at', { ascending: false })
          .order('id')
          .range(x, y),
      )
    },
  })
}

/** Collected, refunded and net per payment method in a range (successful payments only). */
export function useCollectionByMethod({ from, to }: Range) {
  return useQuery({
    queryKey: ['owner', 'collection-by-method', from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_financial_summary', { p_from: from, p_to: to })
      if (error) throw error
      return data.map((r) => ({ ...r, collected: num(r.collected), refunded: num(r.refunded), net: num(r.net) }))
    },
  })
}

/** One day at a glance: visit counts, money in, refunds, new memberships and expenses. Counts only, never who. */
export function useDailySnapshot(date: string) {
  return useQuery({
    queryKey: ['owner', 'daily-snapshot', date],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_daily_snapshot', { p_date: date })
      if (error) throw error
      const r = data[0]
      if (!r) return null
      return { ...r, collected: num(r.collected), refunds: num(r.refunds), expenses: num(r.expenses) }
    },
  })
}

export function useAttendanceDaily({ from, to }: Range, enabled = true) {
  return useQuery({
    queryKey: ['owner', 'attendance-daily', from, to],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_attendance_daily', { p_from: from, p_to: to })
      if (error) throw error
      return data
    },
  })
}

export function useRetention(months = 6) {
  return useQuery({
    queryKey: ['owner', 'retention', months],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_retention', { p_months: months })
      if (error) throw error
      return data
    },
  })
}

export function useAdmissions(grain: 'week' | 'month', periods = 12) {
  return useQuery({
    queryKey: ['owner', 'admissions', grain, periods],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_admissions', { p_grain: grain, p_periods: periods })
      if (error) throw error
      return data
    },
  })
}

/** Memberships that start in a range. */
export function useMembershipsInRange({ from, to }: Range, enabled = true) {
  return useQuery({
    queryKey: ['owner', 'memberships-range', from, to],
    enabled,
    queryFn: async () => {
      return fetchAll((x, y) =>
        supabase
          .from('subscriptions')
          .select('id, member_user_id, plan_name_snapshot, start_date, end_date, price_at_purchase, discount_amount, final_amount, status')
          .gte('start_date', from)
          .lte('start_date', to)
          .order('start_date', { ascending: false })
          .order('id')
          .range(x, y),
      )
    },
  })
}

// ---- Writes (owner-only database functions; each one is logged) ----

export type ExpenseInput = { category: string; amount: number; date: string; note: string; method?: Database['public']['Enums']['payment_method'] }

function useRefreshFinance() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['owner'] })
}

/** The series that are on, found by any of their expenses. */
export function useRecurringExpenses() {
  return useQuery({
    queryKey: ['owner', 'recurring-expenses'],
    queryFn: async () => {
      const { data, error } = await supabase.from('recurring_expenses').select('id, next_on, expense_ids, every').eq('active', true)
      if (error) throw error
      return new Map(data.flatMap((s) => {
        const series: Series = { id: s.id, next_on: s.next_on, every: s.every === 'WEEK' ? 'WEEK' : 'MONTH' }
        return s.expense_ids.map((id) => [id, series] as const)
      }))
    },
  })
}
export type Series = { id: string; next_on: string; every: Every }

const expenseArgs = (v: ExpenseInput) => ({ p_category: v.category, p_amount: v.amount, p_incurred_on: v.date, p_note: v.note, p_method: v.method })

/** With `repeats` the expense and its series are made in one call, so one never lands without the other. */
export async function addExpense({ repeats, ...v }: ExpenseInput & { repeats?: Every }) {
  const { error } = repeats
    ? await supabase.rpc('add_recurring_expense', { ...expenseArgs(v), p_every: repeats })
    : await supabase.rpc('add_expense', expenseArgs(v))
  if (error) throw error
}

export function useAddExpense() {
  return useMutation({ mutationFn: addExpense, onSuccess: useRefreshFinance() })
}

export type ExpenseSave = { id: string; seriesId?: string; v: ExpenseInput; every: Every; steps: Step[] }
export type SaveError = Error & { step: Step; expenseSaved: boolean }

/** Runs the steps in order and stops at the first that fails, saying which and whether the expense itself went in. */
export async function saveExpense({ id, seriesId, v, every, steps }: ExpenseSave) {
  let expenseSaved = false
  for (const step of steps) {
    const { error } = step === 'expense' ? await supabase.rpc('update_expense', { p_expense_id: id, ...expenseArgs(v) })
      : step === 'stop' ? await supabase.rpc('stop_recurring_expense', { p_id: seriesId! })
      // Turning it on, changing how often and giving the coming ones the new details are one call. Without p_every it keeps how often.
      : await supabase.rpc('repeat_expense', { p_expense_id: id, p_every: step === 'coming' ? undefined : every })
    if (error) throw Object.assign(new Error(error.message), { step, expenseSaved })
    if (step === 'expense') expenseSaved = true
  }
}

export function useSaveExpense() {
  // Also after a failure: part of it may have been saved.
  return useMutation({ mutationFn: saveExpense, onSettled: useRefreshFinance() })
}

/** Deletes an expense, first stopping its series when asked: a deleted expense no longer leads to it in the list. */
export async function deleteExpense({ id, stopId }: { id: string; stopId?: string }) {
  if (stopId) {
    const { error } = await supabase.rpc('stop_recurring_expense', { p_id: stopId })
    if (error) throw Object.assign(new Error(error.message), { stopped: false })
  }
  const { error } = await supabase.rpc('delete_expense', { p_expense_id: id })
  if (error) throw Object.assign(new Error(error.message), { stopped: !!stopId })
}

export function useDeleteExpense() {
  return useMutation({ mutationFn: deleteExpense, onSettled: useRefreshFinance() })
}

/** Sets the revenue target from this month on (it carries forward until changed). `null` removes it. */
export function useSetFinanceTarget() {
  const refresh = useRefreshFinance()
  return useMutation({
    mutationFn: async ({ month, amount }: { month: string; amount: number | null }) => {
      // The database function deletes the month's target when the amount is null; the generated type does not say so.
      const { error } = await supabase.rpc('set_finance_target', { p_month: month, p_amount: amount as number })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

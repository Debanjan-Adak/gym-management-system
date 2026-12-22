import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { todayIst } from './ist'

// Dashboard reads. Each database function checks the caller is staff; counts only, except birthdays (names to wish).

/** Member visits today (a count, never who) and money collected today, both by Indian date. */
export function useToday() {
  const day = todayIst()
  return useQuery({
    queryKey: ['owner', 'today', day],
    refetchInterval: 60_000,
    queryFn: async () => {
      const [visits, money] = await Promise.all([
        supabase.rpc('staff_daily_attendance', { p_day: day }),
        supabase.rpc('staff_financial_summary', { p_from: day, p_to: day }),
      ])
      if (visits.error) throw visits.error
      if (money.error) throw money.error
      return {
        visits: visits.data[0]?.visits ?? 0,
        members: visits.data[0]?.members ?? 0,
        collected: money.data.reduce((s, r) => s + Number(r.net), 0),
        payments: money.data.reduce((s, r) => s + r.payments, 0),
      }
    },
  })
}

/** Total / active / expired / inactive / blocked members and how many plans end in 0-3, 4-7 and 8-15 days. */
export function useMemberCounts() {
  return useQuery({
    queryKey: ['owner', 'member-counts'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_member_counts')
      if (error) throw error
      return data[0] ?? null
    },
  })
}

/** Every member with its class (active, expired, inactive, blocked, waiting) and days left, for the filtered list. */
export function useMemberClasses() {
  return useQuery({
    queryKey: ['owner', 'member-classes'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_member_classes')
      if (error) throw error
      return data
    },
  })
}

export function useBirthdaysToday() {
  return useQuery({
    queryKey: ['owner', 'birthdays', todayIst()],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_birthdays_today')
      if (error) throw error
      return data
    },
  })
}

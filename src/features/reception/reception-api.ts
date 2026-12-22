import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { useDebounced } from '@/lib/useDebounced'
import { addDays, todayIst } from '@/features/owner/ist'

// Reads for the front desk. The database decides what a receptionist may see; nothing here is a security boundary.

export function useMemberSearch(text: string) {
  const query = useDebounced(text)
  return useQuery({
    queryKey: ['staff', 'member-search', query],
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc('staff_member_search', { p_query: query }).abortSignal(signal)
      if (error) throw error
      return data
    },
    placeholderData: (prev) => prev, // keep the old list on screen while the next search loads
  })
}


/** The numbers and the "ending soon" list on the Desk home screen. */
export function useDesk() {
  return useQuery({
    queryKey: ['staff', 'desk'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const today = todayIst()
      const head = { count: 'exact', head: true } as const
      const [occupancy, regs, ending, inside, visits] = await Promise.all([
        supabase.from('occupancy_state').select('current_occupancy').eq('id', 1).maybeSingle(),
        supabase.from('registration_requests').select('id', head).eq('status', 'PENDING_REVIEW'),
        supabase
          .from('subscriptions')
          .select('id, member_user_id, plan_name_snapshot, end_date')
          .eq('status', 'ACTIVE')
          .gte('end_date', today)
          .lte('end_date', addDays(today, 7))
          .order('end_date'),
        supabase.from('attendance_sessions').select('id, member_user_id, check_in').eq('status', 'ACTIVE').order('check_in', { ascending: false }).limit(100),
        // Today's check-ins, gone home or not: the desk's arrivals table and its by-hour dots.
        supabase.from('attendance_sessions').select('id, member_user_id, check_in, check_out').gte('check_in', `${today}T00:00:00+05:30`).order('check_in', { ascending: false }).limit(500),
      ])
      if (ending.error) throw ending.error
      if (inside.error) throw inside.error
      const ids = [...new Set([...ending.data, ...inside.data, ...(visits.data ?? [])].map((s) => s.member_user_id))]
      const { data: people, error } = ids.length ? await supabase.from('profiles').select('id, full_name, email, phone').in('id', ids) : { data: [], error: null }
      if (error) throw error
      const byId = new Map(people.map((p) => [p.id, p]))
      const nameOf = (id: string) => byId.get(id)?.full_name ?? byId.get(id)?.email ?? 'Member'
      return {
        // null when the read failed: the desk then hides what it would draw from it.
        visits: visits.error ? null : visits.data.map((s) => ({ ...s, name: nameOf(s.member_user_id) })),
        occupancy: occupancy.data?.current_occupancy ?? null,
        pendingRegs: regs.error ? null : (regs.count ?? 0),
        ending: ending.data.map((s) => ({ ...s, name: nameOf(s.member_user_id), phone: byId.get(s.member_user_id)?.phone ?? null })),
        inside: inside.data.map((s) => ({ ...s, name: nameOf(s.member_user_id) })),
      }
    },
  })
}

export function useFinancialSummary(from: string, to: string) {
  return useQuery({
    queryKey: ['staff', 'financial-summary', from, to],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_financial_summary', { p_from: from, p_to: to })
      if (error) throw error
      return data
    },
  })
}

/** The latest payments taken, with who paid. */
export function useRecentPayments() {
  return useQuery({
    queryKey: ['staff', 'recent-payments'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select('id, member_user_id, amount, payment_method, status, paid_at, created_at')
        .order('created_at', { ascending: false })
        .limit(30)
      if (error) throw error
      const ids = [...new Set(data.map((p) => p.member_user_id))]
      const { data: people, error: e2 } = ids.length ? await supabase.from('profiles').select('id, full_name, email').in('id', ids) : { data: [], error: null }
      if (e2) throw e2
      const byId = new Map(people.map((p) => [p.id, p]))
      return data.map((p) => ({ ...p, name: byId.get(p.member_user_id)?.full_name ?? byId.get(p.member_user_id)?.email ?? 'Member' }))
    },
  })
}


/** Every payment taken in a range (up to 1000), with who paid. For the front desk's payments table. */
export function usePaymentsBetween(from: string, to: string) {
  return useQuery({
    queryKey: ['staff', 'payments-between', from, to],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select('id, member_user_id, amount, payment_method, status, paid_at, created_at, provider_reference')
        .gte('created_at', `${from}T00:00:00+05:30`)
        .lt('created_at', `${addDays(to, 1)}T00:00:00+05:30`)
        .order('created_at', { ascending: false })
        .limit(1000)
      if (error) throw error
      const ids = [...new Set(data.map((p) => p.member_user_id))]
      const { data: people, error: e2 } = ids.length ? await supabase.from('profiles').select('id, full_name, email, phone').in('id', ids) : { data: [], error: null }
      if (e2) throw e2
      const byId = new Map(people.map((p) => [p.id, p]))
      return data.map((p) => ({ ...p, name: byId.get(p.member_user_id)?.full_name ?? byId.get(p.member_user_id)?.email ?? 'Member', phone: byId.get(p.member_user_id)?.phone ?? null }))
    },
  })
}

/** Members who said they plan to come today (staff may read the votes), earliest first, with their name and phone. */
export function useComingToday() {
  return useQuery({
    queryKey: ['staff', 'coming-today', todayIst()],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('arrival_votes')
        .select('id, member_user_id, expected_at')
        .eq('arrival_date', todayIst())
        .eq('status', 'PLANNED')
        .order('expected_at')
      if (error) throw error
      const ids = [...new Set(data.map((v) => v.member_user_id))]
      const { data: people, error: e2 } = ids.length ? await supabase.from('profiles').select('id, full_name, email, phone').in('id', ids) : { data: [], error: null }
      if (e2) throw e2
      const byId = new Map(people.map((p) => [p.id, p]))
      return data.map((v) => ({ ...v, name: byId.get(v.member_user_id)?.full_name ?? byId.get(v.member_user_id)?.email ?? 'Member', phone: byId.get(v.member_user_id)?.phone ?? null }))
    },
  })
}

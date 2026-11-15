import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

// Reads for the front desk. The database decides what a receptionist may see; nothing here is a security boundary.

export function useMemberSearch(query: string) {
  return useQuery({
    queryKey: ['staff', 'member-search', query],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_member_search', { p_query: query })
      if (error) throw error
      return data
    },
    placeholderData: (prev) => prev, // keep the old list on screen while the next search loads
  })
}

const plusDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const todayIst = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

/** The numbers and the "ending soon" list on the Desk home screen. */
export function useDesk() {
  return useQuery({
    queryKey: ['staff', 'desk'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const today = todayIst()
      const head = { count: 'exact', head: true } as const
      const [occupancy, regs, ending] = await Promise.all([
        supabase.from('occupancy_state').select('current_occupancy').eq('id', 1).maybeSingle(),
        supabase.from('registration_requests').select('id', head).eq('status', 'PENDING_REVIEW'),
        supabase
          .from('subscriptions')
          .select('id, member_user_id, plan_name_snapshot, end_date')
          .eq('status', 'ACTIVE')
          .gte('end_date', today)
          .lte('end_date', plusDays(today, 7))
          .order('end_date'),
      ])
      if (ending.error) throw ending.error
      const ids = [...new Set(ending.data.map((s) => s.member_user_id))]
      const { data: people, error } = ids.length ? await supabase.from('profiles').select('id, full_name, email').in('id', ids) : { data: [], error: null }
      if (error) throw error
      const byId = new Map(people.map((p) => [p.id, p]))
      return {
        occupancy: occupancy.data?.current_occupancy ?? null,
        pendingRegs: regs.error ? null : (regs.count ?? 0),
        ending: ending.data.map((s) => ({ ...s, name: byId.get(s.member_user_id)?.full_name ?? byId.get(s.member_user_id)?.email ?? 'Member' })),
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

export { plusDays, todayIst }

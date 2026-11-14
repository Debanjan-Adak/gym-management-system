import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'

export type Subscription = Database['public']['Tables']['subscriptions']['Row']

export function useUserId() {
  const { session } = useAuth()
  const id = session?.user.id
  if (!id) throw new Error('Member screens require a signed-in user')
  return id
}

// RLS limits these to the caller's own rows; the filter just keeps the query explicit.
export function useMySubscriptions() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'subscriptions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('id, plan_name_snapshot, duration_days_snapshot, final_amount, price_at_purchase, discount_amount, start_date, end_date, status, created_at')
        .eq('member_user_id', userId)
        .order('created_at', { ascending: false })
        .limit(10)
      if (error) throw error
      return data
    },
  })
}

type SubRow = NonNullable<ReturnType<typeof useMySubscriptions>['data']>[number]

/** The subscription that matters now: running, else upcoming, else awaiting payment, else latest. */
export function pickCurrent(subs: SubRow[]): SubRow | undefined {
  const order = ['ACTIVE', 'FROZEN', 'SCHEDULED', 'PENDING_PAYMENT']
  for (const status of order) {
    const hit = subs.find((s) => s.status === status)
    if (hit) return hit
  }
  return subs[0]
}

export function useMyPayments() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'payments'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select('id, amount, payment_method, status, paid_at, created_at')
        .eq('member_user_id', userId)
        .order('created_at', { ascending: false })
        .limit(20)
      if (error) throw error
      return data
    },
  })
}

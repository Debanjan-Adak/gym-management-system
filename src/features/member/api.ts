import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'
import { todayIST } from './dates'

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

// ---- Live occupancy (count only, never identities) ----
export function useOccupancy() {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['occupancy'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('occupancy_state')
        .select('current_occupancy, updated_at')
        .eq('id', 1)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })

  useEffect(() => {
    const channel = supabase
      .channel('occupancy-state')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'occupancy_state' }, () => {
        queryClient.invalidateQueries({ queryKey: ['occupancy'] })
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [queryClient])

  return query
}

// ---- Arrival vote: one per member per day (DB-enforced) ----
export function useTodayVote() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'arrival-vote', todayIST()],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('arrival_votes')
        .select('id, expected_at, status')
        .eq('member_user_id', userId)
        .eq('arrival_date', todayIST())
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useSetVote() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { status: 'PLANNED' | 'CANCELLED'; time: string }) => {
      const arrival_date = todayIST()
      const { error } = await supabase.from('arrival_votes').upsert(
        {
          member_user_id: userId,
          arrival_date,
          status: input.status,
          expected_at: `${arrival_date}T${input.time}:00+05:30`,
        },
        { onConflict: 'member_user_id,arrival_date' },
      )
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['member', userId, 'arrival-vote'] }),
  })
}

// ---- Notifications (own inbox; Realtime keeps it fresh) ----
export function useNotifications() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['member', userId, 'notifications'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('id, title, body, read_at, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data
    },
  })

  useEffect(() => {
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ['member', userId, 'notifications'] })
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [queryClient, userId])

  return query
}

export function useMarkRead() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['member', userId, 'notifications'] }),
  })
}

// ---- Own profile (read-only in the app; contact changes go through the front desk) ----
export function useMyProfile() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'profile'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('full_name, email, phone').eq('id', userId).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

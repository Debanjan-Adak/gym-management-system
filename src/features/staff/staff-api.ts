import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { plain } from '@/lib/plain-error'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'

// Reads and actions shared by the owner and reception screens. The database functions check the caller's role
// themselves (OWNER or RECEPTIONIST; refund verification is OWNER only); nothing here is a security boundary.

export type PaymentMethod = Database['public']['Enums']['payment_method']

/** The database words some failures in a friendly way; anything else becomes a plain message. */
export function actionError(e: unknown, fallback: string) {
  const err = e as { code?: string; message?: string } | null
  return (err?.code === '22023' || err?.code === 'P0001') ? plain(err.message, fallback) : fallback
}

export function useMemberSubscriptions(memberId: string | undefined) {
  return useQuery({
    queryKey: ['staff', 'subscriptions', memberId],
    enabled: !!memberId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('id, member_user_id, plan_name_snapshot, status, start_date, end_date, final_amount, notes, created_at, plan_kind, yoga_classes_left')
        .eq('member_user_id', memberId!)
        .order('start_date', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

/** The scheduled resume date of an open freeze, per subscription. */
export function useOpenFreezes(subscriptionIds: string[]) {
  return useQuery({
    queryKey: ['staff', 'freezes', subscriptionIds.join(',')],
    enabled: subscriptionIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('subscription_freezes')
        .select('subscription_id, frozen_on, scheduled_resume_on')
        .in('subscription_id', subscriptionIds)
        .is('resumed_on', null)
      if (error) throw error
      return new Map(data.map((f) => [f.subscription_id, f]))
    },
  })
}

export function useActivePlans() {
  return useQuery({
    queryKey: ['staff', 'plans'],
    queryFn: async () => {
      const { data, error } = await supabase.from('membership_plans').select('id, name, duration_days, price, is_renewal').eq('is_active', true).order('price')
      if (error) throw error
      return data
    },
  })
}

function useRefreshStaff() {
  const qc = useQueryClient()
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['staff'] }), qc.invalidateQueries({ queryKey: ['owner'] })])
}

export type SaleInput = { memberId: string; planId: string; startDate: string | null; discount: number; method: PaymentMethod; reference: string; notes: string; key: string }

export function useSellMembership() {
  const refresh = useRefreshStaff()
  return useMutation({
    mutationFn: async (v: SaleInput) => {
      const { error } = await supabase.rpc('sell_membership', {
        p_member_id: v.memberId, p_plan_id: v.planId, p_start_date: v.startDate as string, p_discount: v.discount, p_method: v.method,
        p_reference: v.reference, p_idempotency: v.key, p_notes: v.notes,
      })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useFreeze() {
  const refresh = useRefreshStaff()
  return useMutation({
    mutationFn: async ({ id, resumeOn, reason }: { id: string; resumeOn: string; reason: string }) => {
      const { error } = await supabase.rpc('freeze_subscription', { p_subscription_id: id, p_resume_on: resumeOn, p_reason: reason })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useUnfreeze() {
  const refresh = useRefreshStaff()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('unfreeze_subscription', { p_subscription_id: id })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useCancelSubscription() {
  const refresh = useRefreshStaff()
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { error } = await supabase.rpc('cancel_subscription', { p_subscription_id: id, p_reason: reason })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

/** Payments of one member, each with its refunds. */
export function useMemberPayments(memberId: string | undefined) {
  return useQuery({
    queryKey: ['staff', 'payments', memberId],
    enabled: !!memberId,
    queryFn: async () => {
      const { data: pays, error } = await supabase
        .from('payments')
        .select('id, amount, payment_method, status, paid_at, created_at, provider_reference')
        .eq('member_user_id', memberId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      const ids = pays.map((p) => p.id)
      // A hundred ids at a time: a long list makes an address the server refuses.
      const parts = await Promise.all(Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) =>
        supabase.from('payment_refunds').select('id, payment_id, amount, status, reason, created_at').in('payment_id', ids.slice(i * 100, i * 100 + 100))))
      const refunds = parts.flatMap(({ data, error: e2 }) => { if (e2) throw e2; return data })
      return pays.map((p) => ({ ...p, refunds: refunds.filter((r) => r.payment_id === p.id) }))
    },
  })
}

export function useInitiateRefund() {
  const refresh = useRefreshStaff()
  return useMutation({
    mutationFn: async ({ paymentId, amount, reason, key }: { paymentId: string; amount: number; reason: string; key: string }) => {
      const { error } = await supabase.rpc('initiate_refund', { p_payment_id: paymentId, p_amount: amount, p_reason: reason, p_idempotency: key })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useVerifyRefund() {
  const refresh = useRefreshStaff()
  return useMutation({
    mutationFn: async ({ id, success, reference }: { id: string; success: boolean; reference: string }) => {
      const { error } = await supabase.rpc('verify_refund', { p_refund_id: id, p_success: success, p_reference: reference })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, todayIst } from '@/features/owner/ist'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'
import type { PaymentMethod } from './staff-api'

// Bills (invoices), PT plans and services, billing settings and the due reports. The database functions check the caller's
// role and take every price from the database (custom items are owner only); nothing here is a security boundary.

type Tables = Database['public']['Tables']
export type BillingSettings = Tables['billing_settings']['Row']
export type BillingSettingsUpdate = Omit<Tables['billing_settings']['Update'], 'id' | 'next_invoice_number' | 'updated_at'>
export type ServicePlan = Tables['service_plans']['Row']
export type ServicePlanInsert = Pick<Tables['service_plans']['Insert'], 'kind' | 'name' | 'description' | 'price' | 'duration_days' | 'is_active'>
export type Invoice = Tables['invoices']['Row']
export type InvoiceLine = Tables['invoice_lines']['Row']
export type LineKind = 'MEMBERSHIP' | 'PERSONAL_TRAINING' | 'SERVICE' | 'CUSTOM'
export type DueKind = 'PLAN' | 'PT' | 'SERVICE'

/** Desk payment methods. There is no payment gateway, so ONLINE_GATEWAY is never offered (the database refuses it too). */
export const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Cash' }, { value: 'UPI', label: 'UPI' }, { value: 'CARD', label: 'Card' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' }, { value: 'OTHER', label: 'Other' },
]

export const KIND_LABEL: Record<string, string> = {
  MEMBERSHIP: 'Membership', PERSONAL_TRAINING: 'Personal training', SERVICE: 'Service', CUSTOM: 'Other item',
}

function useRefresh() {
  const qc = useQueryClient()
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['staff'] }), qc.invalidateQueries({ queryKey: ['owner'] }), qc.invalidateQueries({ queryKey: ['billing'] })])
}

// ---- Settings ----
export function useBillingSettings() {
  return useQuery({
    queryKey: ['billing', 'settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('billing_settings').select('*').eq('id', 1).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useSaveBillingSettings() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (values: BillingSettingsUpdate) => {
      const { error } = await supabase.from('billing_settings').update(values).eq('id', 1)
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

// ---- PT plans and services ----
export function useServicePlans(activeOnly = false) {
  return useQuery({
    queryKey: ['billing', 'service-plans', activeOnly],
    queryFn: async () => {
      let q = supabase.from('service_plans').select('*').order('kind').order('price')
      if (activeOnly) q = q.eq('is_active', true)
      const { data, error } = await q
      if (error) throw error
      return data
    },
  })
}

export function useServicePlan(id: string | undefined) {
  return useQuery({
    queryKey: ['billing', 'service-plan', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('service_plans').select('*').eq('id', id!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useSaveServicePlan(id: string | undefined) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (values: ServicePlanInsert) => {
      const { error } = id ? await supabase.from('service_plans').update(values).eq('id', id) : await supabase.from('service_plans').insert(values)
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

/** Active trainer assignments of a member that carry a monthly PT fee, with the trainer's name. */
export function useMemberPtFees(memberId: string) {
  return useQuery({
    queryKey: ['staff', 'pt-fees', memberId],
    queryFn: async () => {
      const [{ data: links, error }, { data: trainers, error: e2 }] = await Promise.all([
        supabase.from('trainer_clients').select('id, trainer_user_id, monthly_fee').eq('member_user_id', memberId).eq('status', 'ACTIVE').gt('monthly_fee', 0),
        supabase.rpc('staff_trainers'),
      ])
      if (error) throw error
      if (e2) throw e2
      const names = new Map(trainers.map((t) => [t.user_id, t.display_name]))
      return links.map((l) => ({ id: l.id, fee: Number(l.monthly_fee), trainer: names.get(l.trainer_user_id) ?? 'Trainer' }))
    },
  })
}

// ---- Bills ----
export type BillWithLines = Invoice & { invoice_lines: InvoiceLine[] }

export function useMemberInvoices(memberId: string | undefined) {
  return useQuery({
    queryKey: ['billing', 'member-invoices', memberId],
    enabled: !!memberId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('invoices')
        .select('*, invoice_lines(*)')
        .eq('member_user_id', memberId!)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as BillWithLines[]
    },
  })
}

/** Every bill, newest first, for the Bills table (staff RLS decides who may read them). */
export function useAllInvoices() {
  return useQuery({
    queryKey: ['billing', 'all-invoices'],
    queryFn: async () => {
      const { data, error } = await supabase.from('invoices').select('*, invoice_lines(*)').order('created_at', { ascending: false }).limit(2000)
      if (error) throw error
      return data as BillWithLines[]
    },
  })
}

/** One bill with its lines, read once (to make its PDF right after it is saved). */
export async function fetchBill(id: string) {
  const { data, error } = await supabase.from('invoices').select('*, invoice_lines(*)').eq('id', id).single()
  if (error) throw error
  return data as BillWithLines
}

/** The money taken on one bill, oldest first. */
export async function fetchBillPayments(id: string) {
  const { data, error } = await supabase
    .from('payments').select('id, amount, payment_method, paid_at, provider_reference').eq('invoice_id', id).eq('status', 'SUCCESS').order('paid_at')
  if (error) throw error
  return data
}

export function useInvoice(id: string | undefined) {
  return useQuery({
    queryKey: ['billing', 'invoice', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('invoices').select('*, invoice_lines(*)').eq('id', id!).maybeSingle()
      if (error) throw error
      if (!data) return null
      const bill = data as BillWithLines
      const pays = await fetchBillPayments(id!)
      return { ...bill, invoice_lines: [...bill.invoice_lines].sort((a, b) => a.position - b.position), payments: pays }
    },
  })
}

/** One line as the desk builds it. Prices are only sent for CUSTOM lines; the database looks every other price up. */
export type DraftLine = {
  kind: LineKind
  plan_id?: string
  service_plan_id?: string
  trainer_client_id?: string
  description?: string
  unit_price?: number
  quantity?: number
  discount_kind?: 'FIXED' | 'PERCENT'
  discount_value?: number
}

export type CreateInvoiceInput = {
  memberId: string; lines: DraftLine[]; dueOn: string | null; notes: string; key: string
  payment: { amount: number; method: PaymentMethod; reference: string } | null
}

export function useCreateInvoice() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (v: CreateInvoiceInput) => {
      const { data, error } = await supabase.rpc('create_invoice', {
        p_member_id: v.memberId, p_lines: v.lines, p_due_on: v.dueOn as string, p_notes: v.notes, p_idempotency: v.key,
        ...(v.payment ? { p_payment: v.payment } : {}),
      })
      if (error) throw error
      return data
    },
    onSuccess: refresh,
  })
}

export function useRecordInvoicePayment() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (v: { invoiceId: string; amount: number; method: PaymentMethod; reference: string; key: string }) => {
      const { error } = await supabase.rpc('record_invoice_payment', {
        p_invoice_id: v.invoiceId, p_amount: v.amount, p_method: v.method, p_reference: v.reference, p_idempotency: v.key, p_notes: '',
      })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

/** True when a payment of the same amount and method was already recorded on this bill in the last 10 minutes. */
export async function hasRecentSamePayment(invoiceId: string, amount: number, method: PaymentMethod) {
  const since = new Date(Date.now() - 10 * 60_000).toISOString()
  const { data, error } = await supabase
    .from('payments').select('id')
    .eq('invoice_id', invoiceId).eq('status', 'SUCCESS').eq('amount', amount).eq('payment_method', method).gte('created_at', since)
    .limit(1)
  if (error) return false // the warning is a courtesy; never block saving on it
  return data.length > 0
}

export function useVoidInvoice() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { error } = await supabase.rpc('void_invoice', { p_invoice_id: id, p_reason: reason })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useReopenInvoice() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('reopen_invoice', { p_invoice_id: id })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useUpdateInvoiceDetails() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (v: { id: string; dueOn: string; notes: string }) => {
      const { error } = await supabase.rpc('update_invoice_details', { p_invoice_id: v.id, p_due_on: v.dueOn, p_notes: v.notes })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

// ---- Reports ----
/** Owner and front desk only: the server refuses a trainer, so their screens pass `allowed` false. */
export function useDues(kind: DueKind | null, allowed = true) {
  return useQuery({
    enabled: allowed,
    queryKey: ['billing', 'dues', kind],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_dues', kind ? { p_kind: kind } : {})
      if (error) throw error
      return data
    },
  })
}

export function useRenewalsDue(days = 15) {
  return useQuery({
    queryKey: ['billing', 'renewals', days],
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_renewals_due', { p_days: days })
      if (error) throw error
      return data
    },
  })
}

/** Members whose last plan ended in the past few days and who have no newer one, in the shape of useRenewalsDue. */
export function useRecentlyEnded(days = 7) {
  return useQuery({
    queryKey: ['billing', 'renewals', 'ended', days],
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const today = todayIst()
      const { data: ended, error } = await supabase.from('subscriptions').select('member_user_id, plan_name_snapshot, end_date')
        .in('status', ['ACTIVE', 'EXPIRED']).gte('end_date', addDays(today, -days)).lt('end_date', today).order('end_date', { ascending: false })
      if (error) throw error
      const ids = [...new Set(ended.map((s) => s.member_user_id))]
      if (!ids.length) return []
      const [newer, people] = await Promise.all([
        supabase.from('subscriptions').select('member_user_id').in('member_user_id', ids).in('status', ['ACTIVE', 'FROZEN', 'SCHEDULED', 'PENDING_PAYMENT']).gte('end_date', today),
        supabase.from('profiles').select('id, full_name, phone').in('id', ids),
      ])
      if (newer.error) throw newer.error
      if (people.error) throw people.error
      const renewed = new Set(newer.data.map((s) => s.member_user_id))
      return people.data.filter((p) => !renewed.has(p.id)).map((p) => {
        const last = ended.find((s) => s.member_user_id === p.id)!
        return { member_user_id: p.id, member_name: p.full_name, member_phone: p.phone, plan_name: last.plan_name_snapshot, end_date: last.end_date }
      })
    },
  })
}

// ---- Money math (a preview only; the database computes the real numbers the same way) ----
// 80.865 is stored as 80.86499…; 12 digits bring back the exact half, so it rounds up as in the database.
const r2 = (n: number) => Math.round(Number((n * 100).toPrecision(12))) / 100

export function lineMath(unitPrice: number, quantity: number, kind?: 'FIXED' | 'PERCENT', value = 0) {
  const gross = r2(unitPrice * quantity)
  const discount = !kind || !value ? 0 : kind === 'FIXED' ? value : r2((gross * value) / 100)
  return { gross, discount, amount: r2(gross - discount), valid: value >= 0 && discount <= gross && (kind !== 'PERCENT' || value <= 100) }
}

export function billTotals(lines: { gross: number; discount: number }[], taxPercent: number, inclusive: boolean) {
  const subtotal = r2(lines.reduce((s, l) => s + l.gross, 0))
  const discount = r2(lines.reduce((s, l) => s + l.discount, 0))
  const net = r2(subtotal - discount)
  const tax = inclusive ? r2(net - net / (1 + taxPercent / 100)) : r2((net * taxPercent) / 100)
  const total = inclusive ? net : r2(net + tax)
  return { subtotal, discount, tax, taxable: r2(total - tax), total }
}

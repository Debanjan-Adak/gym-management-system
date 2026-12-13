import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { callFunction } from '@/lib/supabase/functions'
import { useRealtimeInvalidate } from '@/lib/supabase/realtime'
import type { Database } from '@/lib/supabase/database.types'
import { todayIST } from '../member/dates'

// Owner reads. The database policies decide what an owner may see; nothing here is a security boundary.

const OPEN_COMPLAINTS = ['SUBMITTED', 'UNDER_REVIEW', 'IN_PROGRESS'] as const
const OPEN_ISSUES = ['OPEN', 'IN_PROGRESS'] as const

const count = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
  const { count: n, error } = await q
  return error ? null : (n ?? 0) // null = could not load, shown as an em dash
}

function plusDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function useOverview() {
  return useQuery({
    queryKey: ['owner', 'overview'],
    queryFn: async () => {
      const today = todayIST()
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
      const head = { count: 'exact', head: true } as const
      const [members, trainers, activeSubs, expiring, pendingRegs, openComplaints, openIssues, plans, occupancy, capacity, revenue, repairs] =
        await Promise.all([
          count(supabase.from('user_roles').select('id', head).eq('role', 'MEMBER').eq('status', 'ACTIVE')),
          count(supabase.from('user_roles').select('id', head).eq('role', 'TRAINER').eq('status', 'ACTIVE')),
          count(supabase.from('subscriptions').select('id', head).in('status', ['ACTIVE', 'FROZEN'])),
          count(supabase.from('subscriptions').select('id', head).eq('status', 'ACTIVE').lte('end_date', plusDays(today, 7)).gte('end_date', today)),
          count(supabase.from('registration_requests').select('id', head).eq('status', 'PENDING_REVIEW')),
          count(supabase.from('complaints').select('id', head).in('status', [...OPEN_COMPLAINTS])),
          count(supabase.from('equipment_issues').select('id', head).in('status', [...OPEN_ISSUES])),
          count(supabase.from('membership_plans').select('id', head).eq('is_active', true)),
          supabase.from('occupancy_state').select('current_occupancy').eq('id', 1).maybeSingle().then((r) => r.data?.current_occupancy ?? null),
          supabase.from('gym_settings').select('max_capacity').eq('id', 1).maybeSingle().then((r) => r.data?.max_capacity ?? null),
          supabase.from('payments').select('amount').eq('status', 'SUCCESS').gte('paid_at', since).then((r) => (r.error ? null : r.data.reduce((s, p) => s + Number(p.amount), 0))),
          // Equipment costs, repair costs and other expenses over the same 30 days.
          supabase
            .rpc('owner_finance_summary', { p_from: plusDays(today, -30), p_to: today })
            .then((r) => (r.error || !r.data[0] ? null : Number(r.data[0].equipment_expenses) + Number(r.data[0].other_expenses))),
        ])
      // Repair costs the owner entered come off revenue, so the figure shown is what the gym kept.
      return { members, trainers, activeSubs, expiring, pendingRegs, openComplaints, openIssues, plans, occupancy, capacity, revenue: revenue === null ? null : revenue - (repairs ?? 0), repairs }
    },
  })
}

/** id -> person, for labelling rows. Owners and receptionists can read every profile. */
export function useDirectory() {
  return useQuery({
    queryKey: ['owner', 'directory'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id, full_name, email, phone')
      if (error) throw error
      return new Map(data.map((p) => [p.id, p]))
    },
  })
}

export function useAllComplaints() {
  return useQuery({
    queryKey: ['owner', 'complaints'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('complaints')
        .select('id, category, title, status, visibility, priority, created_by, created_at')
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw error
      return data
    },
  })
}

export function useMembers() {
  return useQuery({
    queryKey: ['owner', 'members'],
    queryFn: async () => {
      const [roles, subs] = await Promise.all([
        supabase.from('user_roles').select('user_id, role, status'),
        supabase.from('subscriptions').select('member_user_id, plan_name_snapshot, status, end_date, created_at').order('created_at', { ascending: false }),
      ])
      if (roles.error) throw roles.error
      if (subs.error) throw subs.error
      const latest = new Map<string, (typeof subs.data)[number]>()
      for (const s of subs.data) if (!latest.has(s.member_user_id)) latest.set(s.member_user_id, s)
      return roles.data.filter((r) => r.role === 'MEMBER').map((r) => ({ ...r, subscription: latest.get(r.user_id) ?? null }))
    },
  })
}

export function useStaff() {
  return useQuery({
    queryKey: ['owner', 'staff'],
    queryFn: async () => {
      const { data, error } = await supabase.from('user_roles').select('user_id, role, status, created_at').neq('role', 'MEMBER')
      if (error) throw error
      return data
    },
  })
}

export function usePayments() {
  return useQuery({
    queryKey: ['owner', 'payments'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payments')
        .select('id, member_user_id, amount, payment_method, status, paid_at, created_at, provider_reference')
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw error
      return data
    },
  })
}

/** At approval: the plan the new member pays for and how. Becomes their active membership once the account exists. */
export function useRecordSignupPayment() {
  return useMutation({
    mutationFn: async (v: { requestId: string; planId: string; method: Database['public']['Enums']['payment_method'] }) => {
      const { error } = await supabase.rpc('staff_record_registration_payment', { p_request: v.requestId, p_plan: v.planId, p_method: v.method })
      if (error) throw error
    },
  })
}

export function useRegistrations(enabled = true) {
  return useQuery({
    queryKey: ['owner', 'registrations'],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('registration_requests')
        .select('id, invitation_id, registration_type, full_name, email, status, provisioning_status, rejection_reason, submitted_at, chosen_plan:form_data->>plan_id')
        .order('submitted_at', { ascending: false })
        .limit(100)
      if (error) throw error
      return data
    },
  })
}

/** One sign-up for the one-screen approval page, with the answers staff check before approving. */
export function useRegistration(id: string | undefined) {
  return useQuery({
    queryKey: ['owner', 'registration', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('registration_requests')
        .select('id, invitation_id, registration_type, full_name, email, phone, status, provisioning_status, rejection_reason, submitted_at, auth_user_id, chosen_plan:form_data->>plan_id, gender:form_data->>gender, address:form_data->>address, date_of_birth:form_data->>date_of_birth')
        .eq('id', id!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useEquipmentAndIssues() {
  return useQuery({
    queryKey: ['owner', 'equipment'],
    queryFn: async () => {
      const [eq, issues] = await Promise.all([
        supabase.from('equipment').select('id, name, category, status, is_public, image_path').order('name'),
        supabase.from('equipment_issues').select('id, equipment_id, title, priority, status, created_at').order('created_at', { ascending: false }).limit(50),
      ])
      if (eq.error) throw eq.error
      if (issues.error) throw issues.error
      return { equipment: eq.data, issues: issues.data }
    },
  })
}

export function useAllPlans() {
  return useQuery({
    queryKey: ['owner', 'plans'],
    queryFn: async () => {
      const { data, error } = await supabase.from('membership_plans').select('id, name, duration_days, price, is_active, kind, free_yoga_classes').order('price')
      if (error) throw error
      return data
    },
  })
}

export function useGymSettings() {
  return useQuery({
    queryKey: ['owner', 'settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('gym_settings').select('max_capacity, timezone, currency_code').eq('id', 1).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

// ---- Owner actions (database functions from migration owner_manage_complaints_and_capacity) ----
type ComplaintStatus = Database['public']['Enums']['complaint_status']

function useRefreshAfterWrite() {
  const queryClient = useQueryClient()
  return () => Promise.all([queryClient.invalidateQueries({ queryKey: ['owner'] }), queryClient.invalidateQueries({ queryKey: ['member'] })])
}

export function useSetComplaintStatus(id: string) {
  const refresh = useRefreshAfterWrite()
  return useMutation({
    mutationFn: async (status: ComplaintStatus) => {
      const { error } = await supabase.rpc('set_complaint_status', { p_complaint_id: id, p_status: status })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useReviewShare(id: string) {
  const refresh = useRefreshAfterWrite()
  return useMutation({
    mutationFn: async (approve: boolean) => {
      const { error } = await supabase.rpc('review_community_request', { p_complaint_id: id, p_approve: approve })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useSetCapacity() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (capacity: number) => {
      const { error } = await supabase.rpc('set_gym_capacity', { p_max_capacity: capacity })
      if (error) throw error
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['owner'] }),
        queryClient.invalidateQueries({ queryKey: ['gym-capacity'] }),
      ]),
  })
}

// ---- Owner edits that the existing database policies already allow (no migration needed) ----
type PlanInsert = Database['public']['Tables']['membership_plans']['Insert']
type EquipmentInsert = Database['public']['Tables']['equipment']['Insert']
type ProfileUpdate = Database['public']['Tables']['gym_public_profile']['Update']
type IssueStatus = Database['public']['Enums']['equipment_issue_status']

function useRefreshOwnerAndPublic() {
  const queryClient = useQueryClient()
  return () => Promise.all([queryClient.invalidateQueries({ queryKey: ['owner'] }), queryClient.invalidateQueries({ queryKey: ['public'] })])
}

export function usePlan(id: string | undefined) {
  return useQuery({
    queryKey: ['owner', 'plan', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from('membership_plans').select('id, name, description, duration_days, price, is_active, kind, free_yoga_classes, carry_over_yoga').eq('id', id!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

// created_by defaults to the signed-in user in the database; the insert policy requires it to match.
export function useSavePlan(id: string | undefined) {
  const refresh = useRefreshOwnerAndPublic()
  return useMutation({
    mutationFn: async (values: PlanInsert) => {
      const { error } = id ? await supabase.from('membership_plans').update(values).eq('id', id) : await supabase.from('membership_plans').insert(values)
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useEquipmentItem(id: string | undefined) {
  return useQuery({
    queryKey: ['owner', 'equipment-item', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('equipment')
        .select('id, name, category, brand, model, public_description, status, is_public, image_path')
        .eq('id', id!)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useSaveEquipment(id: string | undefined) {
  const refresh = useRefreshOwnerAndPublic()
  return useMutation({
    mutationFn: async (values: EquipmentInsert) => {
      const { error } = id ? await supabase.from('equipment').update(values).eq('id', id) : await supabase.from('equipment').insert(values)
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

/** The owner logs an issue on a machine themselves (members and staff report from their own screens). */
export function useReportIssue() {
  const refresh = useRefreshOwnerAndPublic()
  return useMutation({
    mutationFn: async (v: { equipment_id: string; title: string; description: string; priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' }) => {
      const me = (await supabase.auth.getUser()).data.user?.id
      if (!me) throw new Error('Not signed in')
      const { error } = await supabase.from('equipment_issues').insert({ ...v, reported_by: me, status: 'OPEN' })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useSetIssueStatus() {
  const refresh = useRefreshOwnerAndPublic()
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: IssueStatus }) => {
      const done = status === 'RESOLVED' || status === 'CLOSED'
      const { error } = await supabase.from('equipment_issues').update({ status, resolved_at: done ? new Date().toISOString() : null }).eq('id', id)
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function usePublicProfileEdit() {
  return useQuery({
    queryKey: ['owner', 'public-profile'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('gym_public_profile')
        .select('gym_name, description, address, city, state, postal_code, public_phone, public_email, website_url')
        .eq('id', 1)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export function useSavePublicProfile() {
  const refresh = useRefreshOwnerAndPublic()
  return useMutation({
    mutationFn: async (values: ProfileUpdate) => {
      const { error } = await supabase.from('gym_public_profile').update(values).eq('id', 1)
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

// ---- Attendance, fingerprint log and devices ----
export function useSessions() {
  useRealtimeInvalidate({ table: 'attendance_sessions', queryKey: ['owner', 'sessions'] })
  return useQuery({
    queryKey: ['owner', 'sessions'],
    refetchInterval: 10_000, // demo-friendly: new check-ins appear within seconds
    queryFn: async () => {
      const { data, error } = await supabase
        .from('attendance_sessions')
        .select('id, member_user_id, check_in, check_out, status')
        .order('check_in', { ascending: false })
        .limit(100)
      if (error) throw error
      return data
    },
  })
}

export function useEventLog() {
  return useQuery({
    queryKey: ['owner', 'event-log'],
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('attendance_event_log', { p_limit: 100 })
      if (error) throw error
      return data
    },
  })
}

export function useDevices() {
  return useQuery({
    queryKey: ['owner', 'devices'],
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_devices')
      if (error) throw error
      return data
    },
  })
}

export function useDeviceMappings() {
  return useQuery({
    queryKey: ['owner', 'device-mappings'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_device_mappings')
      if (error) throw error
      return data
    },
  })
}

export function useRegisterDevice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { identifier: string; name: string }) => {
      const { data, error } = await supabase.rpc('register_device', { p_identifier: input.identifier, p_name: input.name })
      if (error) throw error
      return data as { id: string; device_identifier: string; secret: string }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner', 'devices'] }),
  })
}

export function useSetMapping() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { deviceId: string; identifier: string; memberId: string }) => {
      const { error } = await supabase.rpc('set_device_mapping', { p_device_id: input.deviceId, p_identifier: input.identifier, p_member_user_id: input.memberId })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner', 'device-mappings'] }),
  })
}

export function useRevokeMapping() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (mappingId: string) => {
      const { error } = await supabase.rpc('revoke_device_mapping', { p_mapping_id: mappingId })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner', 'device-mappings'] }),
  })
}

// Permanent. The database function checks the role, removes the complaint and its messages, and logs it.
export function useDeleteComplaint(id: string) {
  const refresh = useRefreshAfterWrite()
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('delete_complaint', { p_complaint_id: id })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}


// ---- Registration: invitations, review, account creation, fingerprint link ----
type Reply<T = unknown> = { success: boolean; error?: string; data?: T }

export function useInvitations() {
  return useQuery({
    queryKey: ['owner', 'invitations'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('registration_invitations')
        .select('id, registration_type, intended_name, status, expires_at, created_at')
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data
    },
  })
}

export function useCreateInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    // No name or contact: the person types those on the link (create_open_invitation, migration 20261122130000).
    mutationFn: async (v: { minutes: number; type?: 'MEMBER' | 'TRAINER' }) => {
      const call = supabase.rpc.bind(supabase) as unknown as (fn: string, a: Record<string, unknown>) => Promise<{ data: { token?: string } | null; error: { message: string } | null }>
      const { data, error } = await call('create_open_invitation', { p_type: v.type ?? 'MEMBER', p_minutes: v.minutes })
      if (error || !data?.token) throw new Error(error?.message ?? 'failed')
      return data.token
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner', 'invitations'] }),
  })
}

export function useReservations() {
  return useQuery({
    queryKey: ['owner', 'reservations'],
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_fingerprint_reservations')
      if (error) throw error
      return data
    },
  })
}

/** Fingerprint number per registration: from the waiting line, or from the key board once linked
 *  (list_registration_fingerprints, migration 20261129100000; not in the generated types yet). */
export function useRegistrationFingerprints() {
  return useQuery({
    queryKey: ['owner', 'registration-fingerprints'],
    refetchInterval: 10_000,
    queryFn: async () => {
      const call = supabase.rpc.bind(supabase) as unknown as (fn: string) => Promise<{
        data: { registration_request_id: string; fingerprint_id: number | null; state: string }[] | null
        error: { message: string } | null
      }>
      const { data, error } = await call('list_registration_fingerprints')
      if (error) throw error
      return data ?? []
    },
  })
}

function useRegistrationAction<V>(run: (v: V) => Promise<Reply>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: V) => {
      const r = await run(v)
      if (!r.success) throw new Error(r.error ?? 'failed')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner'] }),
  })
}

export const useDecideRegistration = () =>
  useRegistrationAction((v: { id: string; decision: 'APPROVE' | 'REJECT'; reason?: string }) =>
    callFunction<Reply>('registration-decision', { asUser: true, body: { request_id: v.id, decision: v.decision, rejection_reason: v.reason ?? '' } }).then((r) => r.data),
  )

export const useCreateAccount = () =>
  useRegistrationAction((id: string) => callFunction<Reply>('registration-provision', { asUser: true, body: { request_id: id } }).then((r) => r.data))

export function useLinkFingerprintNow() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (invitationId: string) => {
      const { data, error } = await supabase.rpc('link_fingerprint_now', { p_invitation_id: invitationId })
      if (error) throw error
      if (!data) throw new Error('not ready')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner'] }),
  })
}

// ---- Analytics (owner-only database functions; they refuse anyone else) ----

export type Grain = 'day' | 'week' | 'month' | 'year'

/** Average members inside per hour of the day (Indian time) over the last N days. */
export function useUtilization(days = 30) {
  return useQuery({
    queryKey: ['owner', 'utilization', days],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_utilization', { p_days: days })
      if (error) throw error
      return data
    },
  })
}

export function useGymAvgVisit(days = 30) {
  return useQuery({
    queryKey: ['owner', 'avg-visit', days],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_gym_avg_visit', { p_days: days })
      if (error) throw error
      return data[0] ?? null
    },
  })
}

export function useVisitStats(days = 30) {
  return useQuery({
    queryKey: ['owner', 'visit-stats', days],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_visit_stats', { p_days: days })
      if (error) throw error
      return data
    },
  })
}

export function useRevenueSeries(grain: Grain, periods = 12) {
  return useQuery({
    queryKey: ['owner', 'revenue-series', grain, periods],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_revenue_series', { p_grain: grain, p_periods: periods })
      if (error) throw error
      return data
    },
  })
}

export function useMovement(grain: Grain, periods = 12) {
  return useQuery({
    queryKey: ['owner', 'movement', grain, periods],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_membership_movement', { p_grain: grain, p_periods: periods })
      if (error) throw error
      return data
    },
  })
}

export function useTrainerStats(days = 30) {
  return useQuery({
    queryKey: ['owner', 'trainer-stats', days],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_trainer_stats', { p_days: days })
      if (error) throw error
      return data
    },
  })
}

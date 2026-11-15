import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

// Owner reads and writes for individual members, trainers and repair costs.
// The database decides who may do what; owner-only functions check the role themselves.

/** One member's visits between two instants (newest first). */
export function useMemberSessions(memberId: string | undefined, fromIso: string, toIso: string) {
  return useQuery({
    queryKey: ['owner', 'member-sessions', memberId, fromIso, toIso],
    enabled: !!memberId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('attendance_sessions')
        .select('id, check_in, check_out, status')
        .eq('member_user_id', memberId!)
        .gte('check_in', fromIso)
        .lt('check_in', toIso)
        .order('check_in', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

/** Every visit by one member in the last N days, for the weekday summary. */
export function useMemberRecent(memberId: string | undefined, days = 90) {
  return useQuery({
    queryKey: ['owner', 'member-recent', memberId, days],
    enabled: !!memberId,
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86_400_000).toISOString()
      const { data, error } = await supabase
        .from('attendance_sessions')
        .select('check_in')
        .eq('member_user_id', memberId!)
        .gte('check_in', since)
        .limit(1000)
      if (error) throw error
      return data
    },
  })
}

export function useTrainerClients() {
  return useQuery({
    queryKey: ['owner', 'trainer-clients'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('trainer_clients')
        .select('id, trainer_user_id, member_user_id, monthly_fee, started_on, status')
        .eq('status', 'ACTIVE')
        .order('started_on', { ascending: false })
      if (error) throw error
      return data
    },
  })
}

function useRefreshTrainers() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['owner'] })
}

export function useSetTrainerMargin() {
  const refresh = useRefreshTrainers()
  return useMutation({
    mutationFn: async ({ trainerId, percent }: { trainerId: string; percent: number }) => {
      const { error } = await supabase.rpc('set_trainer_margin', { p_trainer_id: trainerId, p_percent: percent })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useSetClientFee() {
  const refresh = useRefreshTrainers()
  return useMutation({
    mutationFn: async ({ linkId, fee }: { linkId: string; fee: number }) => {
      const { error } = await supabase.rpc('set_client_fee', { p_trainer_client_id: linkId, p_fee: fee })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

/** Link a member to a trainer with the personal-training fee they pay per month. */
export function useAssignClient() {
  const refresh = useRefreshTrainers()
  return useMutation({
    mutationFn: async ({ trainerId, memberId, fee }: { trainerId: string; memberId: string; fee: number }) => {
      const { data: auth } = await supabase.auth.getUser()
      const { error } = await supabase
        .from('trainer_clients')
        .insert({ trainer_user_id: trainerId, member_user_id: memberId, monthly_fee: fee, assigned_by: auth.user?.id })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useEndClient() {
  const refresh = useRefreshTrainers()
  return useMutation({
    mutationFn: async (linkId: string) => {
      const { error } = await supabase
        .from('trainer_clients')
        .update({ status: 'COMPLETED', ended_on: new Date().toISOString().slice(0, 10) })
        .eq('id', linkId)
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useSetRepairCost() {
  const refresh = useRefreshTrainers()
  return useMutation({
    mutationFn: async ({ issueId, cost }: { issueId: string; cost: number | null }) => {
      const { error } = await supabase.rpc('set_issue_repair_cost', { p_issue_id: issueId, p_cost: cost as number })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

/** One piece of equipment with every issue raised against it. */
export function useEquipmentDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['owner', 'equipment-detail', id],
    enabled: !!id,
    queryFn: async () => {
      const [eq, issues] = await Promise.all([
        supabase.from('equipment').select('id, name, category, brand, model, public_description, status, is_public, created_at').eq('id', id!).maybeSingle(),
        supabase
          .from('equipment_issues')
          .select('id, title, description, priority, status, repair_cost, resolution_note, resolved_at, created_at')
          .eq('equipment_id', id!)
          .order('created_at', { ascending: false }),
      ])
      if (eq.error) throw eq.error
      if (issues.error) throw issues.error
      return { equipment: eq.data, issues: issues.data }
    },
  })
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'

// Staff shifts, days and pay (owner only; the database refuses everyone else).

export type PaySettings = Database['public']['Tables']['staff_pay_settings']['Row']
export type Shift = Database['public']['Tables']['staff_shifts']['Row']
export type StaffDay = Database['public']['Functions']['owner_staff_days']['Returns'][number]
export type PayrollRow = Database['public']['Functions']['owner_staff_payroll']['Returns'][number]

const KEY = ['owner', 'staff-pay'] as const

/** 'YYYY-MM-01' of the month containing d (IST). */
export const monthOf = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d).slice(0, 7) + '-01'
export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`
}
export const monthEnd = (month: string) => {
  const next = shiftMonth(month, 1)
  const d = new Date(`${next}T00:00:00Z`)
  d.setUTCDate(0)
  return d.toISOString().slice(0, 10)
}
export const monthLabel = (month: string) =>
  new Date(`${month}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function usePayroll(month: string) {
  return useQuery({
    queryKey: [...KEY, 'payroll', month],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_staff_payroll', { p_month: month })
      if (error) throw error
      return data
    },
  })
}

export function useStaffDays(userId: string | undefined, month: string) {
  return useQuery({
    queryKey: [...KEY, 'days', userId, month],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('owner_staff_days', { p_from: month, p_to: monthEnd(month), p_user: userId! })
      if (error) throw error
      return data
    },
  })
}

// ---- The signed-in trainer or receptionist: their own pay slip (my_pay_slip / my_staff_days, caller only) ----

export function useMyPaySlip(month: string) {
  return useQuery({
    queryKey: ['staff', 'my-pay', month],
    queryFn: async () => {
      const [slip, days] = await Promise.all([
        supabase.rpc('my_pay_slip', { p_month: month }),
        supabase.rpc('my_staff_days', { p_from: month, p_to: monthEnd(month) }),
      ])
      if (slip.error) throw slip.error
      if (days.error) throw days.error
      return { slip: slip.data[0] ?? null, days: days.data }
    },
  })
}

export function useShifts(userId: string | undefined) {
  return useQuery({
    queryKey: [...KEY, 'shifts', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('staff_shifts').select('*').eq('user_id', userId!).order('weekday')
      if (error) throw error
      return data
    },
  })
}

/** Every weekly shift of these people at once, for the roster grid. */
export function useAllShifts(userIds: string[]) {
  return useQuery({
    queryKey: [...KEY, 'all-shifts', userIds.join(',')],
    enabled: userIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('staff_shifts').select('*').in('user_id', userIds)
      if (error) throw error
      return data
    },
  })
}

export function usePaySettings(userId: string | undefined) {
  return useQuery({
    queryKey: [...KEY, 'settings', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from('staff_pay_settings').select('*').eq('user_id', userId!).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** Whether this person has an active fingerprint on a reader. */
export function useHasFingerprint(userId: string | undefined) {
  return useQuery({
    queryKey: [...KEY, 'fingerprint', userId],
    enabled: !!userId,
    queryFn: async () => {
      const [mapped, queued] = await Promise.all([
        // The tables themselves are closed to the browser; these two functions check the role.
        supabase.rpc('list_device_mappings'),
        supabase.rpc('list_enrollment_queue'),
      ])
      if (mapped.error) throw mapped.error
      if (queued.error) throw queued.error
      return {
        linked: mapped.data.some((m) => m.member_user_id === userId && m.is_active),
        queued: queued.data.some((q) => q.member_user_id === userId && ['QUEUED', 'CLAIMED', 'ENROLLED'].includes(q.status)),
      }
    },
  })
}

function useRefresh() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: KEY })
}

export function useSaveWeek(userId: string) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (days: { weekday: number; start_time: string; end_time: string; required_minutes: number }[]) => {
      const { error } = await supabase.rpc('owner_set_staff_week', { p_user: userId, p_days: days })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useSavePay(userId: string) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (v: Omit<PaySettings, 'user_id' | 'updated_at' | 'updated_by'>) => {
      const me = (await supabase.auth.getUser()).data.user?.id ?? null
      const { error } = await supabase.from('staff_pay_settings').upsert({ ...v, user_id: userId, updated_at: new Date().toISOString(), updated_by: me })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export function useSetOverride(userId: string) {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: async (v: { work_date: string; kind: 'EXCUSED' | 'TIMES' | null; check_in?: string | null; check_out?: string | null; note?: string | null }) => {
      if (v.kind === null) {
        const { error } = await supabase.from('staff_day_overrides').delete().eq('user_id', userId).eq('work_date', v.work_date)
        if (error) throw error
        return
      }
      const me = (await supabase.auth.getUser()).data.user?.id ?? null
      const { error } = await supabase.from('staff_day_overrides').upsert({
        user_id: userId, work_date: v.work_date, kind: v.kind,
        check_in: v.kind === 'TIMES' ? v.check_in : null, check_out: v.kind === 'TIMES' ? v.check_out : null,
        note: v.note || null, set_by: me, set_at: new Date().toISOString(),
      })
      if (error) throw error
    },
    onSuccess: refresh,
  })
}

export type StaffScan = { member_user_id: string; check_in: string; check_out: string | null; status: string }

/** Every in and out of these people in the month (IST), oldest first. */
export function useStaffScans(userIds: string[], month: string) {
  return useQuery({
    queryKey: [...KEY, 'scans', userIds.join(','), month],
    enabled: userIds.length > 0,
    queryFn: async () => {
      const from = new Date(`${month}T00:00:00+05:30`).toISOString()
      const to = new Date(`${shiftMonth(month, 1)}T00:00:00+05:30`).toISOString()
      const { data, error } = await supabase
        .from('attendance_sessions')
        .select('member_user_id, check_in, check_out, status')
        .in('member_user_id', userIds)
        .gte('check_in', from)
        .lt('check_in', to)
        .order('check_in')
      if (error) throw error
      return data as StaffScan[]
    },
  })
}

/** Scans grouped per person per IST day, newest day first. */
export function scansByDay(rows: StaffScan[]) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
  const groups = new Map<string, { user_id: string; date: string; scans: StaffScan[] }>()
  for (const r of rows) {
    const date = day.format(new Date(r.check_in))
    const k = `${date}|${r.member_user_id}`
    const g = groups.get(k) ?? { user_id: r.member_user_id, date, scans: [] }
    g.scans.push(r)
    groups.set(k, g)
  }
  return [...groups.values()].sort((a, b) => (a.date === b.date ? a.user_id.localeCompare(b.user_id) : b.date.localeCompare(a.date)))
}

import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/fetchAll'
import { useRealtimeInvalidate } from '@/lib/supabase/realtime'
import { istStart } from './ist'

// Attendance reads for a date range. `from` and `to` are Indian dates (to is inclusive); the database only sees the instants.
const bounds = (from: string, to: string) => {
  const end = new Date(`${to}T00:00:00Z`)
  end.setUTCDate(end.getUTCDate() + 1)
  return { start: istStart(from), end: istStart(end.toISOString().slice(0, 10)) }
}

/** Every visit in the range, for a download. */
export const fetchVisits = (from: string, to: string) => {
  const { start, end } = bounds(from, to)
  return fetchAll((a, b) => supabase.from('attendance_sessions').select('id, member_user_id, check_in, check_out, status')
    .gte('check_in', start).lt('check_in', end).order('check_in', { ascending: false }).order('id').range(a, b))
}

/** Every fingerprint tap in the range, for a download. */
export const fetchTaps = (from: string, to: string) => {
  const { start, end } = bounds(from, to)
  return fetchAll((a, b) => supabase.rpc('attendance_event_log_range', { p_from: start, p_to: end, p_limit: b - a + 1, p_offset: a }))
}

export function useSessionsRange(from: string, to: string, limit: number) {
  useRealtimeInvalidate({ table: 'attendance_sessions', queryKey: ['owner', 'sessions-range'] })
  return useQuery({
    queryKey: ['owner', 'sessions-range', from, to, limit],
    refetchInterval: 15_000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { start, end } = bounds(from, to)
      // The database hands over 1000 rows at most in one go.
      const rows: { id: string; member_user_id: string; check_in: string; check_out: string | null; status: string }[] = []
      while (rows.length < limit) {
        const size = Math.min(1000, limit - rows.length)
        const { data, error } = await supabase
          .from('attendance_sessions')
          .select('id, member_user_id, check_in, check_out, status')
          .gte('check_in', start)
          .lt('check_in', end)
          .order('check_in', { ascending: false })
          .order('id')
          .range(rows.length, rows.length + size - 1)
        if (error) throw error
        rows.push(...data)
        if (data.length < size) break
      }
      return rows
    },
  })
}

/** Fingerprint events in the range, newest first. Filtered in the database by the device's own timestamp. */
export function useEventLogRange(from: string, to: string, limit: number) {
  return useQuery({
    queryKey: ['owner', 'event-log-range', from, to, limit],
    refetchInterval: 15_000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { start, end } = bounds(from, to)
      const { data, error } = await supabase.rpc('attendance_event_log_range', { p_from: start, p_to: end, p_limit: limit, p_offset: 0 })
      if (error) throw error
      return data
    },
  })
}

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { lastYoga, modeFor, useMode } from '@/lib/mode'
import { optimistic, patch } from '@/lib/optimistic'
import { supabase } from '@/lib/supabase/client'
import { fetchAll } from '@/lib/supabase/fetchAll'
import { useRealtimeInvalidate } from '@/lib/supabase/realtime'
import { toast } from '@/lib/toast'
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
        .select('id, plan_name_snapshot, duration_days_snapshot, final_amount, price_at_purchase, discount_amount, start_date, end_date, status, created_at, plan_kind, yoga_classes_left')
        .eq('member_user_id', userId)
        .order('created_at', { ascending: false })
        .limit(10)
      if (error) throw error
      return data
    },
  })
}

type SubRow = NonNullable<ReturnType<typeof useMySubscriptions>['data']>[number]

/** Whether the member app is in yoga mode (lib/mode.ts), and whether the plan lets the member switch. In yoga mode the
 *  gym-only screens are left out. While the plan loads, what this device last showed. */
export function useYoga() {
  const userId = useUserId()
  const subs = useMySubscriptions()
  const choice = useMode((s) => s.mode)
  if (!subs.data) return { yoga: lastYoga(userId), canSwitch: false, loading: subs.isPending }
  return { ...modeFor(pickCurrent(subs.data)?.plan_kind, choice), loading: false }
}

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

  useRealtimeInvalidate({ table: 'occupancy_state', queryKey: ['occupancy'] })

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

type Vote = { id: string; expected_at: string | null; status: string }
export function useSetVote() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const at = (time: string) => `${todayIST()}T${time}:00+05:30`
  return useMutation(optimistic(queryClient, {
    // Not an upsert: the INSERT policy only allows PLANNED, and an upsert is checked as an insert.
    // Insert the first vote of the day; afterwards update the same row (cancel / change time).
    mutationFn: async (input: { existingId?: string; status: 'PLANNED' | 'CANCELLED'; time: string }) => {
      const arrival_date = todayIST()
      const change = () => supabase.from('arrival_votes').update({ status: input.status, expected_at: at(input.time) }).eq('member_user_id', userId)
      let { error } = input.existingId
        ? await change().eq('id', input.existingId)
        // Not coming, and no row known yet: change today's if there is one, never add a planned visit.
        : input.status === 'CANCELLED' ? await change().eq('arrival_date', arrival_date)
        : await supabase.from('arrival_votes').insert({ member_user_id: userId, arrival_date, status: 'PLANNED', expected_at: at(input.time) })
      // A second tap before the first row's id was known: the row is there now, so it is changed instead.
      if (error?.code === '23505') ({ error } = await change().eq('arrival_date', arrival_date))
      if (error) throw error
    },
    patches: [patch<Vote | null, { existingId?: string; status: string; time: string }>(['member', userId, 'arrival-vote', todayIST()],
      (old, v) => ({ id: old?.id ?? v.existingId ?? '', status: v.status, expected_at: at(v.time) }))],
    failed: 'Your time was not saved',
    also: [['member', userId, 'arrival-vote'], ['expected-arrivals']],
  }))
}

// ---- Notifications (own inbox; Realtime keeps it fresh) ----
export function useNotifications() {
  const userId = useUserId()
  const query = useQuery({
    queryKey: ['member', userId, 'notifications'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('id, notification_type, title, body, data, read_at, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data
    },
  })

  useRealtimeInvalidate({ table: 'notifications', filter: `user_id=eq.${userId}`, queryKey: ['member', userId, 'notifications'] })

  return query
}

/** Shows notifications as read before the server answers. A failed save makes them unread again and says so. */
function useOptimisticRead(userId: string) {
  const queryClient = useQueryClient()
  const key = ['member', userId, 'notifications']
  type Row = { id: string; read_at: string | null }
  return {
    onMutate: async (id?: string) => {
      await queryClient.cancelQueries({ queryKey: key })
      const ids = new Set(queryClient.getQueryData<Row[]>(key)?.filter((n) => !n.read_at && (!id || n.id === id)).map((n) => n.id))
      const now = new Date().toISOString()
      queryClient.setQueryData<Row[]>(key, (old) => old?.map((n) => (ids.has(n.id) ? { ...n, read_at: now } : n)))
      return { ids }
    },
    onError: (_e: unknown, _v: unknown, ctx: { ids: Set<string> } | undefined) => {
      queryClient.setQueryData<Row[]>(key, (old) => old?.map((n) => (ctx?.ids.has(n.id) ? { ...n, read_at: null } : n)))
      toast({ tone: 'bad', title: "Couldn't mark as read", body: 'Try again in a moment.' })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  }
}

export function useMarkRead() {
  const userId = useUserId()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).eq('user_id', userId)
      if (error) throw error
    },
    ...useOptimisticRead(userId),
  })
}

export function useDeleteNotification() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const key = ['member', userId, 'notifications']
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('notifications').delete().eq('id', id).eq('user_id', userId)
      if (error) throw error
    },
    // The row leaves the list at once; a failed delete brings it back.
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<{ id: string }[]>(key)
      queryClient.setQueryData<{ id: string }[]>(key, (old) => old?.filter((n) => n.id !== id))
      return { before }
    },
    // Its own message below, so a lost connection is not said twice.
    meta: { ownToast: true },
    onError: (_e, _id, ctx) => {
      if (ctx?.before) queryClient.setQueryData(key, ctx.before)
      toast({ tone: 'bad', title: "Couldn't delete", body: 'Try again in a moment.' })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}

/** Deletes the picked notifications. They leave the list at once; a failed delete brings them back and says so. */
export function useDeleteNotifications() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const key = ['member', userId, 'notifications']
  return useMutation({
    mutationFn: async (ids: string[]) => {
      // The ids travel in the URL, so they go a hundred at a time.
      for (let i = 0; i < ids.length; i += 100) {
        const { error } = await supabase.from('notifications').delete().in('id', ids.slice(i, i + 100)).eq('user_id', userId)
        if (error) throw error
      }
    },
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<{ id: string }[]>(key)
      const gone = new Set(ids)
      queryClient.setQueryData<{ id: string }[]>(key, (old) => old?.filter((n) => !gone.has(n.id)))
      return { before }
    },
    onError: (_e, _ids, ctx) => {
      if (ctx?.before) queryClient.setQueryData(key, ctx.before)
      toast({ tone: 'bad', title: "Couldn't delete", body: 'Try again in a moment.' })
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}

/** Deletes every notification of the signed-in person. The list empties at once; a failed delete brings it back. */
export function useClearNotifications() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const key = ['member', userId, 'notifications']
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('notifications').delete().eq('user_id', userId)
      if (error) throw error
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData(key)
      queryClient.setQueryData(key, [])
      return { before }
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) queryClient.setQueryData(key, ctx.before) },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}

export function useMarkAllRead() {
  const userId = useUserId()
  const read = useOptimisticRead(userId)
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', userId).is('read_at', null)
      if (error) throw error
    },
    ...read,
    onMutate: () => read.onMutate(),
  })
}

// ---- Own profile (read-only in the app; contact changes go through the front desk) ----
export function useMyProfile() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'profile'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('full_name, email, phone, avatar_path, created_at').eq('id', userId).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

// ---- Database helper functions (migration member_read_helpers) ----
export function useGymCapacity() {
  return useQuery({
    queryKey: ['gym-capacity'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('gym_capacity')
      if (error) throw error
      return data // null until the owner sets a capacity
    },
  })
}

export function useMyTrainer() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'trainer'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_trainer')
      if (error) throw error
      return data[0] ?? null
    },
  })
}

export function useExpectedArrivals() {
  return useQuery({
    queryKey: ['expected-arrivals', todayIST()],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('expected_arrivals')
      if (error) throw error
      return data
    },
  })
}

// ---- Own gym visits (IN / OUT times recorded by the entry device) ----
export function useMyAttendance() {
  const userId = useUserId()
  // Check-ins and check-outs arrive instantly; the interval below is only a safety net.
  useRealtimeInvalidate({ table: 'attendance_sessions', filter: `member_user_id=eq.${userId}`, queryKey: ['member', userId, 'attendance'] })
  return useQuery({
    queryKey: ['member', userId, 'attendance'],
    refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('attendance_sessions')
        .select('id, check_in, check_out, status')
        .eq('member_user_id', userId)
        .order('check_in', { ascending: false })
        .limit(60)
      if (error) throw error
      return data
    },
  })
}

// ---- Own visits in a date range (IST days, both ends included) for the history and report ----
export function useMyAttendanceRange(from: string, to: string) {
  const userId = useUserId()
  return useQuery({
    // Under the 'attendance' key, so the Realtime invalidation above refreshes this too.
    queryKey: ['member', userId, 'attendance', 'range', from, to],
    queryFn: async () => {
      const end = new Date(Date.parse(`${to}T00:00:00+05:30`) + 86_400_000).toISOString()
      return fetchAll((a, b) =>
        supabase
          .from('attendance_sessions')
          .select('id, check_in, check_out, status')
          .eq('member_user_id', userId)
          .gte('check_in', `${from}T00:00:00+05:30`)
          .lt('check_in', end)
          .order('check_in', { ascending: false })
          .order('id')
          .range(a, b),
      )
    },
  })
}

// ---- Every visit, newest first, for the activity calendar and streaks ----
export function useMyVisitTimes() {
  const userId = useUserId()
  return useQuery({
    // Under the 'attendance' key, so the Realtime invalidation in useMyAttendance refreshes this too.
    queryKey: ['member', userId, 'attendance', 'all-times'],
    queryFn: async () => {
      return fetchAll((a, b) =>
        supabase
          .from('attendance_sessions')
          .select('check_in, check_out, status')
          .eq('member_user_id', userId)
          .order('check_in', { ascending: false })
          .order('id')
          .range(a, b),
      )
    },
  })
}

// ---- Digital membership card (migration my_member_card): own row only ----
export function useMyMemberCard() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'card'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_member_card')
      if (error) throw error
      return data[0] ?? null
    },
  })
}

// ---- Trainers in the gym right now (a count, never names) ----
export function useTrainersPresent() {
  return useQuery({
    queryKey: ['trainers-present'],
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('trainers_present')
      if (error) throw error
      return data
    },
  })
}

/** The member's open visit, if they are in the gym right now. */
export function useInsideNow() {
  const query = useMyAttendance()
  const open = query.data?.find((s) => s.status === 'ACTIVE') ?? null
  return { open, isPending: query.isPending }
}

// ---- Leaderboard boards (RPC member_leaderboard; own row is included even outside the top) ----
export type Board = 'STREAK' | 'WEEK' | 'ALL'
export const BOARD_LIMIT = 20
export function useLeaderboardBoard(board: Board, enabled = true) {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'leaderboard', board],
    enabled,
    // The board before stays on screen while the next one loads.
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('member_leaderboard', { p_board: board, p_limit: BOARD_LIMIT })
      if (error) throw error
      // The generated type says number, but a member who was not ranked before comes back null.
      return data as (Omit<(typeof data)[number], 'previous_rank'> & { previous_rank: number | null })[]
    },
  })
}

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BOARD_LIMIT, useUserId } from '@/features/member/api'
import { addDays } from '@/features/owner/ist'
import { lastYoga, teaching } from '@/lib/mode'
import { optimistic, patch } from '@/lib/optimistic'
import { supabase } from '@/lib/supabase/client'
import { toast } from '@/lib/toast'

/** "Today", "Tomorrow" or the weekday, and the date. */
export function classDay(date: string, today: string) {
  const at = new Date(`${date}T00:00:00Z`)
  const day = date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : at.toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' })
  return { day, date: at.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }) }
}

/** The next Saturday and Sunday. `coming` is a count for staff and null for members. */
export function useYogaWeekend() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['yoga', 'weekend', userId],
    // Trainers cannot hear other people's votes, so the headcount is fetched again every minute.
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('yoga_weekend')
      if (error) throw error
      // The generated types say never null.
      return data as { class_date: string; closed: boolean; agenda: string | null; coming: number | null }[]
    },
  })
}

export function useSetAgenda() {
  const userId = useUserId()
  const queryClient = useQueryClient()
  type Day = { class_date: string; agenda: string | null }
  return useMutation(optimistic(queryClient, {
    mutationFn: async (input: { date: string; agenda: string }) => {
      const { error } = await supabase.rpc('set_yoga_agenda', { p_date: input.date, p_agenda: input.agenda })
      if (error) throw error
    },
    patches: [patch<Day[], { date: string; agenda: string }>(['yoga', 'weekend', userId], (old, v) => old.map((d) => (d.class_date === v.date ? { ...d, agenda: v.agenda.trim() || null } : d)))],
    failed: 'The agenda was not saved',
    also: [['yoga']],
  }))
}

type Vote = { id: string; arrival_date: string; status: 'PLANNED' | 'CANCELLED' }
const votesKey = (userId: string, dates: string[]) => ['member', userId, 'arrival-vote', 'classes', ...dates]

/** The member's own answers for the class days. */
export function useClassVotes(dates: string[]) {
  const userId = useUserId()
  return useQuery({
    queryKey: votesKey(userId, dates),
    enabled: dates.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('arrival_votes').select('id, arrival_date, status').eq('member_user_id', userId).in('arrival_date', dates)
      if (error) throw error
      return data as Vote[]
    },
  })
}

/** Coming or not, with no time: the class has its own. Shown at once, put back if the save fails. */
export function useClassVote(dates: string[]) {
  const userId = useUserId()
  const queryClient = useQueryClient()
  const key = votesKey(userId, dates)
  return useMutation({
    // Not an upsert: the INSERT policy only allows PLANNED. Insert the first answer; afterwards update the same row.
    mutationFn: async ({ date, existingId, status }: { date: string; existingId?: string; status: Vote['status'] }) => {
      let id = existingId
      if (!id) {
        const { data, error } = await supabase.from('arrival_votes').insert({ member_user_id: userId, arrival_date: date, status: 'PLANNED', expected_at: null }).select('id').single()
        if (error) throw error
        if (status === 'PLANNED') return
        id = data.id
      }
      const { error } = await supabase.from('arrival_votes').update({ status, expected_at: null }).eq('id', id).eq('member_user_id', userId)
      if (error) throw error
    },
    onMutate: async ({ date, existingId, status }) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<Vote[]>(key)?.find((v) => v.arrival_date === date)
      queryClient.setQueryData<Vote[]>(key, (old) => [...(old ?? []).filter((v) => v.arrival_date !== date), { id: existingId ?? '', arrival_date: date, status }])
      return { before }
    },
    onError: (_e, { date }, ctx) => {
      queryClient.setQueryData<Vote[]>(key, (old) => [...(old ?? []).filter((v) => v.arrival_date !== date), ...(ctx?.before ? [ctx.before] : [])])
      toast({ tone: 'bad', title: 'Couldn’t save', body: 'Try again.' })
    },
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['member', userId, 'arrival-vote'] }),
      queryClient.invalidateQueries({ queryKey: ['yoga'] }),
    ]),
  })
}

export type YogaBoard = 'MONTH' | 'ALL'

/** Class days in a row: this month's longest run, or the longest ever. There is no earlier rank. */
export function useYogaBoard(board: YogaBoard, enabled = true) {
  const userId = useUserId()
  return useQuery({
    queryKey: ['yoga', 'board', userId, board],
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('yoga_leaderboard', { p_board: board, p_limit: BOARD_LIMIT })
      if (error) throw error
      return data.map((r) => ({ ...r, previous_rank: null as number | null }))
    },
  })
}

/** Whether the signed-in trainer teaches yoga, and only yoga. While loading, what this device last knew. */
export function useMyYogaTrainer() {
  const userId = useUserId()
  const q = useQuery({
    queryKey: ['yoga', 'teacher', userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('trainer_profiles').select('specializations').eq('user_id', userId).maybeSingle()
      if (error) throw error
      return data?.specializations ?? []
    },
  })
  if (q.data) return { ...teaching(q.data), loading: false }
  const last = lastYoga(userId)
  return { teachesYoga: last, onlyYoga: last, loading: q.isPending }
}

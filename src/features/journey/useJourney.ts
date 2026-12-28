import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { gymIconUrl, useGymProfile } from '@/features/public/api'
import { useStreaks, useWeekDays } from '@/features/member/ActivityCalendar'
import { useMyProfile, useMyVisitTimes, useUserId, useYoga } from '@/features/member/api'
import { visitDate } from '@/features/member/attendance-stats'
import { loadWelcomeAssets } from '@/features/member/card/welcomeCard'
import { todayIST } from '@/features/member/dates'
import { useMyPrs } from '@/features/member/pr-api'
import { useMeasurements } from '@/features/progress/progress-api'
import { supabase } from '@/lib/supabase/client'
import { journeyFigures, liftsOf } from './figures'

/** The member's own first day on a plan. Asked for on its own: the plan list only holds the newest few. */
function useJoinedOn() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'joined'],
    queryFn: async () => {
      const { data, error } = await supabase.from('subscriptions').select('start_date').eq('member_user_id', userId)
        .in('status', ['ACTIVE', 'FROZEN', 'EXPIRED']).order('start_date').limit(1)
      if (error) throw error
      return data[0]?.start_date ?? null
    },
  })
}

/** Everything the picture is made from: real figures, this week, the gym's icon, and the fonts loaded. */
export function useJourney() {
  const userId = useUserId()
  const visits = useMyVisitTimes()
  const joined = useJoinedOn()
  const prs = useMyPrs()
  const body = useMeasurements(userId)
  const profile = useMyProfile()
  const gym = useGymProfile()
  const { yoga } = useYoga()
  const days = new Set((visits.data ?? []).map((v) => visitDate(v.check_in)))
  const { current, max, pending } = useStreaks(days)
  const week = useWeekDays(days)

  const url = gymIconUrl(gym.data)
  const [assets, setAssets] = useState<{ url: string | null; icon: HTMLImageElement | null } | null>(null)
  useEffect(() => {
    let live = true
    // Asked for with CORS, so a logo from another host cannot lock the canvas; one that will not load is left out.
    void loadWelcomeAssets(url).then((a) => live && setAssets({ url, icon: a.gym }))
    return () => { live = false }
  }, [url])

  const queries = [visits, joined, prs, body]
  const ready = !pending && !gym.isPending && !profile.isPending && assets?.url === url && queries.every((q) => !q.isPending)
  const data = {
    figures: ready
      ? journeyFigures({
        today: todayIST(), since: joined.data ?? null, visits: visits.data ?? [], streak: current, best: max, yoga,
        lifts: yoga ? [] : liftsOf(prs.data ?? []),
        weights: (body.data ?? []).flatMap((r) => (r.weight_kg == null ? [] : [Number(r.weight_kg)])),
      })
      : [],
    week: week.map(({ day, short, state }) => ({ day, short, state })),
  }
  // Held steady between renders, or the picture would be drawn again on every one.
  const key = JSON.stringify(data)
  const [steady, setSteady] = useState({ key, data })
  if (steady.key !== key) setSteady({ key, data })

  return {
    ready,
    broken: queries.some((q) => q.isLoadingError),
    retry: () => queries.forEach((q) => void q.refetch()),
    gym: gym.data?.gym_name?.trim() || '',
    name: profile.data?.full_name?.trim().split(/\s+/)[0] ?? '',
    icon: assets?.icon ?? null,
    ...steady.data,
  }
}

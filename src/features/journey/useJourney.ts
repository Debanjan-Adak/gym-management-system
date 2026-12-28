import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { useStreaks } from '@/features/member/ActivityCalendar'
import { useMyProfile, useMyVisitTimes, useUserId, useYoga } from '@/features/member/api'
import { visitDate } from '@/features/member/attendance-stats'
import { loadWelcomeAssets } from '@/features/member/card/welcomeCard'
import { todayIST } from '@/features/member/dates'
import { useMyPrs } from '@/features/member/pr-api'
import { useMeasurements } from '@/features/progress/progress-api'
import { supabase } from '@/lib/supabase/client'
import { journeyFigures, liftOf } from './figures'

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

/** Everything the picture is made from: real figures, the gym's name and logo, and the fonts loaded. */
export function useJourney() {
  const userId = useUserId()
  const profile = useMyProfile()
  const visits = useMyVisitTimes()
  const joined = useJoinedOn()
  const prs = useMyPrs()
  const body = useMeasurements(userId)
  const gym = useGymProfile()
  const { yoga } = useYoga()
  const { current, pending } = useStreaks(new Set((visits.data ?? []).map((v) => visitDate(v.check_in))))

  // Only a logo the gym uploaded: without one the picture is drawn with the name alone.
  const url = gymLogoUrl(gym.data)
  const [assets, setAssets] = useState<{ url: string | null; logo: HTMLImageElement | null } | null>(null)
  useEffect(() => {
    let live = true
    // Asked for with CORS, so a logo from another host cannot lock the canvas; one that will not load is left out.
    void loadWelcomeAssets(url).then((a) => live && setAssets({ url, logo: a.gym }))
    return () => { live = false }
  }, [url])

  const queries = [profile, visits, joined, prs, body]
  const ready = !pending && !gym.isPending && assets?.url === url && queries.every((q) => !q.isPending)
  const figures = ready
    ? journeyFigures({
      today: todayIST(), since: joined.data ?? null, visits: visits.data?.length ?? 0, streak: current, yoga,
      lift: yoga ? null : liftOf(prs.data ?? []),
      weights: (body.data ?? []).flatMap((r) => (r.weight_kg == null ? [] : [Number(r.weight_kg)])),
    })
    : []
  // Held steady between renders, or the picture would be drawn again on every one.
  const key = JSON.stringify(figures)
  const [steady, setSteady] = useState({ key, figures })
  if (steady.key !== key) setSteady({ key, figures })

  return {
    ready,
    broken: queries.some((q) => q.isLoadingError),
    retry: () => queries.forEach((q) => void q.refetch()),
    name: profile.data?.full_name?.trim() || 'Member',
    gym: gym.data?.gym_name?.trim() || '',
    logo: assets?.logo ?? null,
    figures: steady.figures,
  }
}

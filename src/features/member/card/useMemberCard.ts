import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { supabase } from '@/lib/supabase/client'
import { useMyProfile, useMySubscriptions, useUserId } from '../api'
import { drawWelcomeCard, loadWelcomeAssets, type WelcomeData, type WelcomeImages } from './welcomeCard'

/** The member's own facts for the card: gender, address and the day they joined (their own profile row). */
function useMyCardFacts() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'card-facts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('gender, address, created_at').eq('id', userId).maybeSingle()
      if (error) throw error
      return data ?? { gender: null, address: null, created_at: null }
    },
  })
}

/** Whether this device's share sheet takes an image file. */
export const canShareImage = () =>
  typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'card.png', { type: 'image/png' })] })

/** What the member card says and how to draw it: shared by the Plan page and the profile's share button. */
export function useMemberCard() {
  const profile = useMyProfile()
  const facts = useMyCardFacts()
  const subs = useMySubscriptions()
  const { data: gym } = useGymProfile()
  const [img, setImg] = useState<WelcomeImages | null>(null)
  const logo = gymLogoUrl(gym)

  // The running plan, else the next one to start.
  const sub = subs.data?.find((s) => s.status === 'ACTIVE') ?? subs.data?.find((s) => s.status === 'SCHEDULED') ?? null
  const data: WelcomeData = useMemo(() => ({
    name: profile.data?.full_name ?? null, gender: facts.data?.gender ?? null, registeredOn: facts.data?.created_at ?? null,
    plan: sub?.plan_name_snapshot ?? null, start: sub?.start_date ?? null, end: sub?.end_date ?? null,
    address: facts.data?.address ?? null, gym: gym?.gym_name ?? null,
  }), [profile.data, facts.data, sub, gym])

  useEffect(() => {
    let live = true
    loadWelcomeAssets(logo).then((i) => live && setImg(i))
    return () => { live = false }
  }, [logo])

  const loading = profile.isPending || facts.isPending || subs.isPending
  const broken = profile.isError || facts.isError || subs.isError
  const refetch = () => { void profile.refetch(); void facts.refetch(); void subs.refetch() }
  const draw = useMemo(() => (img ? (canvas: HTMLCanvasElement) => drawWelcomeCard(canvas, data, img) : null), [data, img])

  return { data, draw, loading, broken, refetch, ready: !!draw && !loading && !broken }
}

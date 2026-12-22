import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { usePhotoUrl } from '@/features/staff/members-api'
import { supabase } from '@/lib/supabase/client'
import { useMyMemberCard, useMyProfile, useMySubscriptions, useUserId } from '../api'
import { GENDER_LABEL } from '@/features/staff/GenderAddressFields'
import { cardSub, drawWelcomeCard, loadWelcomeAssets, type WelcomeData, type WelcomeImages } from './welcomeCard'

/** The member's own photo and gender. The key sits under 'details', so saving on the profile page refreshes it. */
function useMyPhoto() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'details', 'card'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('avatar_path, gender, card_colour').eq('id', userId).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** Whether this device's share sheet takes an image file. */
export const canShareImage = () =>
  typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'card.png', { type: 'image/png' })] })

/** What the member card says and how to draw it: shared by the Plan page and the profile's share button. */
export function useMemberCard() {
  const userId = useUserId()
  const profile = useMyProfile()
  const mine = useMyPhoto()
  const path = mine.data?.avatar_path
  const subs = useMySubscriptions()
  const number = useMyMemberCard() // the member's own fingerprint number (my_member_card)
  const { data: gym } = useGymProfile()
  const photo = usePhotoUrl(path)
  const [assets, setAssets] = useState<{ key: string; img: WelcomeImages } | null>(null)
  const logo = gymLogoUrl(gym)

  const sub = cardSub(subs.data)
  const no = number.data?.member_no
  const data: WelcomeData = useMemo(() => ({
    id: userId, colour: mine.data?.card_colour, name: profile.data?.full_name ?? null, gender: GENDER_LABEL[mine.data?.gender ?? ''] ?? null, memberNo: no || null,
    plan: sub?.plan_name_snapshot ?? null, end: sub?.end_date ?? null, status: sub?.status ?? null, gym: gym?.gym_name ?? null,
  }), [userId, profile.data, mine.data, no, sub, gym])

  const key = `${logo ?? ''}|${photo.data ?? ''}`
  useEffect(() => {
    let live = true
    loadWelcomeAssets(logo, photo.data).then((img) => live && setAssets({ key, img }))
    return () => { live = false }
  }, [key, logo, photo.data])

  const loading = profile.isPending || mine.isPending || subs.isPending || number.isPending
  const broken = profile.isError || mine.isError || subs.isError
  const refetch = () => { void profile.refetch(); void mine.refetch(); void subs.refetch(); void number.refetch() }
  const draw = useMemo(() => (assets ? (canvas: HTMLCanvasElement) => drawWelcomeCard(canvas, data, assets.img) : null), [data, assets])
  // The same card in a colour not saved yet, for the card studio.
  const drawAs = useMemo(() => (assets ? (canvas: HTMLCanvasElement, colour: string) => drawWelcomeCard(canvas, { ...data, colour }, assets.img) : null), [data, assets])
  // A photo still on its way would be missing from a saved picture.
  const photoPending = !!path && photo.isPending

  return { data, draw, drawAs, loading, broken, refetch, ready: !!draw && assets?.key === key && !photoPending && !loading && !broken }
}

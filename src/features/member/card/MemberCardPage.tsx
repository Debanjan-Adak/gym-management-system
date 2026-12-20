import { DownloadSimple } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { Spinner } from '@/components/ui/spinner'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { canvasPng, shareOrDownload } from '@/lib/share'
import { supabase } from '@/lib/supabase/client'
import { useMyProfile, useMySubscriptions, useUserId } from '../api'
import { CARD_H, CARD_W } from './drawCard'
import { drawWelcomeCard, loadWelcomeAssets, type WelcomeData, type WelcomeImages } from './welcomeCard'
import { btn } from '@/components/shared/styles'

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

/** The member's card is the welcome card: name, plan and dates, drawn on a picture they can save or share. */
export default function MemberCardPage() {
  const profile = useMyProfile()
  const facts = useMyCardFacts()
  const subs = useMySubscriptions()
  const { data: gym } = useGymProfile()
  const ref = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<WelcomeImages | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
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
  useEffect(() => {
    if (img && ref.current) drawWelcomeCard(ref.current, data, img)
  }, [data, img])

  const loading = profile.isPending || facts.isPending || subs.isPending
  const broken = profile.isError || facts.isError || subs.isError
  const refetch = () => { void profile.refetch(); void facts.refetch(); void subs.refetch() }

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Member card</h1>
      {broken ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
          <p className="font-semibold">Couldn&apos;t load your card</p>
          <button onClick={refetch} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
        </div>
      ) : (
        <div className="flex max-w-xl flex-col gap-4">
          {loading && <SkeletonCard className="aspect-[1012/638] w-full rounded-[var(--radius-lg)]" />}
          <canvas
            ref={ref}
            width={CARD_W}
            height={CARD_H}
            role="img"
            aria-label={`Member card for ${data.name ?? 'member'}`}
            className={`block h-auto w-full rounded-[var(--radius-lg)] border ${loading ? 'hidden' : ''}`}
          />
          <button
            type="button"
            disabled={saving || loading || !img}
            onClick={async () => {
              if (!ref.current) return
              setSaving(true)
              setFailed(false)
              try {
                await shareOrDownload(await canvasPng(ref.current), 'member-card.png', { title: 'Member card' })
              } catch {
                setFailed(true)
              } finally {
                setSaving(false)
              }
            }}
            className={`${primaryBtn} inline-flex items-center justify-center gap-2`}
          >
            <DownloadSimple size={20} aria-hidden="true" />
            {saving ? <><Spinner />Saving…</> : 'Download card'}
          </button>
          {failed && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t save the card. Try again.</p>}
        </div>
      )}
    </>
  )
}

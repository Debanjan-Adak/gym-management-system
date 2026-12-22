import { IdentificationCard, WhatsappLogo } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { HoloCard } from '@/features/member/card/HoloCard'
import { canvasPng, shareOrDownload } from '@/lib/share'
import { cardSub, drawWelcomeCard, loadWelcomeAssets, welcomeText, type WelcomeData, type WelcomeImages } from '@/features/member/card/welcomeCard'
import { waHref } from '@/lib/contact'
import { GENDER_LABEL } from './GenderAddressFields'
import { useFingerprintIds, useGenderAddress, useMemberDirectory, usePhotoUrl } from './members-api'
import { useMemberSubscriptions } from './staff-api'
import { Spinner } from '@/components/ui/spinner'
import { SkeletonCard } from '@/components/shared/Skeleton'

/** A new member's card with a welcome message, sent to their WhatsApp. Phones: the share sheet carries the picture
 *  and the text (pick their chat). PC: the picture downloads and WhatsApp opens with the text, to attach it there. */
export function WelcomeCard({ memberId }: { memberId: string }) {
  const member = useMemberDirectory().data?.find((m) => m.user_id === memberId)
  const subs = useMemberSubscriptions(memberId)
  const own = useGenderAddress(memberId)
  const gender = GENDER_LABEL[own.data?.gender ?? ''] ?? null
  const colour = own.data?.card_colour
  const { data: gym } = useGymProfile()
  const numbers = useFingerprintIds() // owner and front desk; anyone else gets none, and the card leaves it out
  const photo = usePhotoUrl(member?.avatar_path)
  const [assets, setAssets] = useState<{ key: string; img: WelcomeImages } | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'downloaded' | 'error'>('idle')
  const logo = gymLogoUrl(gym)

  const sub = cardSub(subs.data)
  const number = numbers.data?.get(memberId)?.[0] ?? null
  const data: WelcomeData = useMemo(() => ({
    id: memberId, colour, name: member?.full_name ?? null, gender, memberNo: number, plan: sub?.plan_name_snapshot ?? null,
    end: sub?.end_date ?? null, status: sub?.status ?? null, gym: gym?.gym_name ?? null,
  }), [memberId, colour, member, gender, number, sub, gym])

  const key = `${logo ?? ''}|${photo.data ?? ''}`
  useEffect(() => {
    let live = true
    loadWelcomeAssets(logo, photo.data).then((img) => live && setAssets({ key, img }))
    return () => { live = false }
  }, [key, logo, photo.data])
  const draw = useMemo(() => (assets ? (canvas: HTMLCanvasElement) => drawWelcomeCard(canvas, data, assets.img) : null), [data, assets])

  const ready = assets?.key === key && !(member?.avatar_path && photo.isPending) && !!member && !own.isPending && subs.isSuccess && !numbers.isPending
  const send = async () => {
    if (!draw) return
    setState('busy')
    try {
      const picture = document.createElement('canvas')
      draw(picture)
      const text = welcomeText(data)
      const name = `${(data.name ?? 'member').replace(/[^\w]+/g, '-').toLowerCase()}-card.png`
      const r = await shareOrDownload(await canvasPng(picture), name, { title: 'Member card', text })
      if (r === 'downloaded') {
        const wa = waHref(member?.phone, text)
        if (wa) window.open(wa, '_blank', 'noopener')
      }
      setState(r === 'downloaded' ? 'downloaded' : 'idle')
    } catch {
      setState('error')
    }
  }

  return (
    <section aria-label="Welcome card" className="flex flex-col gap-3">
      {draw ? <HoloCard draw={draw} label={`Member card for ${data.name ?? 'member'}`} />
        : <SkeletonCard className="mx-auto aspect-[1012/638] w-full max-w-md rounded-[var(--radius-lg)]" />}
      {!member?.phone && member && <p className="text-sm text-muted-foreground">No mobile number saved, so WhatsApp can't open their chat. Share the picture yourself.</p>}
      <button type="button" disabled={!ready || state === 'busy'} onClick={send} className={`${primaryBtn} inline-flex items-center justify-center gap-2`}>
        <WhatsappLogo size={20} weight="bold" aria-hidden="true" />
        {state === 'busy' ? <><Spinner />Preparing…</> : 'Send on WhatsApp'}
      </button>
      {state === 'downloaded' && <p role="status" className="text-sm text-muted-foreground">The card was downloaded. Attach it in the WhatsApp chat that opened.</p>}
      {state === 'error' && <p role="alert" className="text-sm text-[var(--danger)]">Couldn't make the picture. Try again.</p>}
    </section>
  )
}

/** "Welcome card" on a member's page: the card in a sheet, to send it again. */
export function WelcomeCardButton({ memberId, className = '' }: { memberId: string; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className={`inline-flex h-12 items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10 ${className}`}>
        <IdentificationCard size={18} weight="bold" aria-hidden="true" />
        Welcome card
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Welcome card">
        <WelcomeCard memberId={memberId} />
      </Sheet>
    </>
  )
}

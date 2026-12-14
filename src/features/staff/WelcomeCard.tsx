import { IdentificationCard, WhatsappLogo } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { gymLogoUrl, useGymProfile } from '@/features/public/api'
import { CARD_H, CARD_W } from '@/features/member/card/drawCard'
import { canvasPng, shareOrDownload } from '@/lib/share'
import { drawWelcomeCard, loadWelcomeAssets, welcomeText, type WelcomeData, type WelcomeImages } from '@/features/member/card/welcomeCard'
import { waHref } from '@/lib/contact'
import { useGenderAddress, useMemberDirectory } from './members-api'
import { useMemberSubscriptions } from './staff-api'
import { Spinner } from '@/components/ui/spinner'

/** A new member's card with a welcome message, sent to their WhatsApp. Phones: the share sheet carries the picture
 *  and the text (pick their chat). PC: the picture downloads and WhatsApp opens with the text, to attach it there. */
export function WelcomeCard({ memberId }: { memberId: string }) {
  const member = useMemberDirectory().data?.find((m) => m.user_id === memberId)
  const facts = useGenderAddress(memberId)
  const subs = useMemberSubscriptions(memberId)
  const { data: gym } = useGymProfile()
  const ref = useRef<HTMLCanvasElement>(null)
  const [img, setImg] = useState<WelcomeImages | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'downloaded' | 'error'>('idle')
  const logo = gymLogoUrl(gym)

  // The plan on the card: the running one, else the next one to start.
  const sub = subs.data?.find((s) => s.status === 'ACTIVE') ?? subs.data?.find((s) => s.status === 'SCHEDULED') ?? null
  const data: WelcomeData = useMemo(() => ({
    name: member?.full_name ?? null, gender: facts.data?.gender ?? null, registeredOn: facts.data?.created_at ?? null,
    plan: sub?.plan_name_snapshot ?? null, start: sub?.start_date ?? null, end: sub?.end_date ?? null,
    address: facts.data?.address ?? null, gym: gym?.gym_name ?? null,
  }), [member, facts.data, sub, gym])

  useEffect(() => {
    let live = true
    loadWelcomeAssets(logo).then((i) => live && setImg(i))
    return () => { live = false }
  }, [logo])
  useEffect(() => {
    if (img && ref.current) drawWelcomeCard(ref.current, data, img)
  }, [data, img])

  const ready = !!img && !!member && facts.isSuccess && subs.isSuccess
  const send = async () => {
    if (!ref.current) return
    setState('busy')
    try {
      const text = welcomeText(data)
      const name = `${(data.name ?? 'member').replace(/[^\w]+/g, '-').toLowerCase()}-card.png`
      const r = await shareOrDownload(await canvasPng(ref.current), name, { title: 'Member card', text })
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
      <canvas ref={ref} width={CARD_W} height={CARD_H} role="img" aria-label={`Member card for ${data.name ?? 'member'}`}
        className="block h-auto w-full rounded-[var(--radius-lg)] border" />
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

import { DownloadSimple, ShareNetwork } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { Spinner } from '@/components/ui/spinner'
import { canvasPng, shareOrDownload } from '@/lib/share'
import { dragBack } from '@/lib/motion'
import { CARD_H, CARD_W } from './drawCard'
import { canShareImage, useMemberCard } from './useMemberCard'
import { btn } from '@/components/shared/styles'

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** The member's card is the welcome card: name, plan and dates, drawn on a picture they can save or share.
 *  Sits at the top of the Plan page, with the page title beside its two buttons. */
export default function MemberCardPage({ title = 'Member card' }: { title?: string }) {
  const card = useMemberCard()
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => (ref.current ? dragBack(ref.current) : undefined), [])
  const [busy, setBusy] = useState<'download' | 'share' | null>(null)
  const [failed, setFailed] = useState(false)
  const [canShare] = useState(canShareImage)

  const { draw } = card
  useEffect(() => {
    if (draw && ref.current) draw(ref.current)
  }, [draw])

  const send = async (how: 'download' | 'share') => {
    if (!ref.current) return
    setBusy(how)
    setFailed(false)
    try {
      const blob = await canvasPng(ref.current)
      if (how === 'share') await shareOrDownload(blob, 'member-card.png', { title: 'Member card' })
      else save(blob, 'member-card.png')
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h1 className="min-w-0 flex-1 text-4xl font-black">{title}</h1>
        <button type="button" aria-label="Download card" title="Download card" disabled={!!busy || !card.ready} onClick={() => send('download')} className={btn('primary', 'icon')}>
          {busy === 'download' ? <Spinner /> : <DownloadSimple size={22} weight="bold" aria-hidden="true" />}
        </button>
        {canShare && (
          <button type="button" aria-label="Share card" title="Share card" disabled={!!busy || !card.ready} onClick={() => send('share')} className={btn('primary', 'icon')}>
            {busy === 'share' ? <Spinner /> : <ShareNetwork size={22} weight="bold" aria-hidden="true" />}
          </button>
        )}
      </div>
      {card.broken ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
          <p className="font-semibold">Couldn&apos;t load your card</p>
          <button onClick={card.refetch} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
        </div>
      ) : (
        <div className="flex max-w-xl flex-col gap-4">
          {card.loading && <SkeletonCard className="aspect-[1012/638] w-full rounded-[var(--radius-lg)]" />}
          <canvas
            ref={ref}
            width={CARD_W}
            height={CARD_H}
            role="img"
            aria-label={`Member card for ${card.data.name ?? 'member'}`}
            className={`block h-auto w-full rounded-[var(--radius-lg)] ${card.loading ? 'hidden' : ''}`}
          />
          {failed && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t save the card. Try again.</p>}
        </div>
      )}
    </>
  )
}

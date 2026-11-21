import { DownloadSimple } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useMyMemberCard } from '../api'
import { CARD_H, CARD_W, drawCard, loadCardFonts, type CardData, type CardDesign } from './drawCard'

const DESIGNS: { id: CardDesign; label: string }[] = [
  { id: 'modern', label: 'Modern' },
  { id: 'classic', label: 'Classic' },
  { id: 'bold', label: 'Bold' },
]

/** Saves the card as a PNG: the share sheet on phones that can share files, a normal download otherwise. */
async function savePng(data: CardData, design: CardDesign) {
  const canvas = document.createElement('canvas')
  drawCard(canvas, data, design)
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('Could not make the image')
  const name = `member-card-${design}.png`
  const file = new File([blob], name, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Member card' })
      return
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return // the member closed the share sheet
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

function CardPreview({ data, design }: { data: CardData; design: CardDesign }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let live = true
    const draw = () => live && ref.current && drawCard(ref.current, data, design)
    draw()
    loadCardFonts().then(draw) // draw again once the fonts are ready
    return () => {
      live = false
    }
  }, [data, design])
  const label = `Member card for ${data.full_name ?? 'member'}, ${data.member_no ? `number ${data.member_no}` : 'ID pending'}`
  return (
    <canvas
      ref={ref}
      width={CARD_W}
      height={CARD_H}
      role="img"
      aria-label={label}
      className="block h-auto w-full rounded-[var(--radius-lg)] shadow-[0_12px_32px_rgb(0_0_0/0.35)]"
    />
  )
}

export default function MemberCardPage() {
  const { data, isPending, isError, refetch } = useMyMemberCard()
  const [design, setDesign] = useState<CardDesign>('modern')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Member card</h1>
      {isPending ? (
        <SkeletonCard className="aspect-[1012/638] w-full max-w-xl rounded-[var(--radius-lg)]" />
      ) : isError ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border p-5">
          <p className="font-semibold">Couldn&apos;t load your card</p>
          <button onClick={() => refetch()} className="mt-3 rounded-full border px-5 text-sm">Try again</button>
        </div>
      ) : !data ? (
        <div className="rounded-[var(--radius-lg)] border border-dashed p-6">
          <p className="font-semibold">Card not available yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Ask at the front desk.</p>
        </div>
      ) : (
        <div className="flex max-w-xl flex-col gap-4">
          <div className="overflow-x-auto">
            <FilterTabs label="Card design" value={design} onChange={setDesign} tabs={DESIGNS} />
          </div>
          <CardPreview data={data} design={design} />
          {!data.member_no && <p className="text-sm text-muted-foreground">Your member number shows here once the front desk adds you to the entry machine.</p>}
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true)
              setFailed(false)
              try {
                await loadCardFonts()
                await savePng(data, design)
              } catch {
                setFailed(true)
              } finally {
                setSaving(false)
              }
            }}
            className={`${primaryBtn} inline-flex items-center justify-center gap-2`}
          >
            <DownloadSimple size={20} aria-hidden="true" />
            {saving ? 'Saving…' : 'Download card'}
          </button>
          {failed && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t save the card. Try again.</p>}
          <p className="text-xs text-[var(--text-faint)]">This card is for show. Entry still uses the machine at the door.</p>
        </div>
      )}
    </>
  )
}

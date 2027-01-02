import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { SlideConfirm } from '@/components/shared/SlideConfirm'
import { useUnsaved, Window } from '@/components/shared/Window'
import { supabase } from '@/lib/supabase/client'
import { optimistic, patch } from '@/lib/optimistic'
import { useUserId } from '../api'
import { cardColour, COLOUR_NAMES } from './cardColour'
import { CARD_H, CARD_W } from './drawCard'
import { HoloCard } from './HoloCard'
import type { useMemberCard } from './useMemberCard'

type Card = ReturnType<typeof useMemberCard>

/** One finish on offer: a small copy of their own card in that colour. Until the card can be drawn, the colour alone. */
function Swatch({ colour, draw, on, onPick }: { colour: string; draw: Card['drawAs']; on: boolean; onPick: () => void }) {
  const name = colour[0].toUpperCase() + colour.slice(1)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = canvas.current
    if (el && draw) draw(el, colour, Math.round(el.clientWidth * devicePixelRatio))
  }, [draw, colour])
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onPick} className="kit-press flex min-w-0 flex-col items-center gap-2 rounded-[var(--radius-md)] text-base font-semibold">
      {/* The corners are the card's own (74 of its width and height), so the outline follows them. */}
      <canvas ref={canvas} aria-hidden="true" style={{ backgroundColor: `var(--ref-${colour})`, aspectRatio: `${CARD_W} / ${CARD_H}`, borderRadius: `${7400 / CARD_W}% / ${7400 / CARD_H}%` }}
        className={`w-full ${on ? 'outline-2 outline-offset-2 outline-foreground' : ''}`} />
      {name}
    </button>
  )
}

function Studio({ card, onDone }: { card: Card; onDone: () => void }) {
  const userId = useUserId()
  const qc = useQueryClient()
  const key = ['member', userId, 'details', 'card']
  const now = cardColour(userId, card.data.colour).slice('--ref-'.length)
  const [draft, setDraft] = useState(now)
  const changed = draft !== now
  // The new colour shows at once and the window closes; a failed save puts the old one back and offers it again.
  const save = useMutation(optimistic(qc, {
    mutationFn: async (colour: string) => {
      const { error } = await supabase.from('profiles').update({ card_colour: colour }).eq('id', userId)
      if (error) throw error
    },
    patches: [patch<object, string>(key, (before, colour) => ({ ...before, card_colour: colour }))],
    failed: 'Your card colour was not saved',
  }))
  useUnsaved(changed && save.isIdle)
  const { drawAs } = card
  const draw = useMemo(() => drawAs && ((canvas: HTMLCanvasElement) => drawAs(canvas, draft)), [drawAs, draft])
  return (
    <div className="flex flex-col gap-6">
      {/* A new key per colour: the light sweeps over the card each time it changes. */}
      {draw && <HoloCard key={draft} draw={draw} label={`Your card in ${draft}`} />}
      <div role="radiogroup" aria-label="Card colour" className="grid grid-cols-3 gap-4">
        {COLOUR_NAMES.map((c) => <Swatch key={c} colour={c} draw={card.ready ? drawAs : null} on={c === draft} onPick={() => setDraft(c)} />)}
      </div>
      <div className="flex flex-col gap-2">
        {/* Nothing to confirm while the colour is the one they have; the room stays, so the window keeps its height. */}
        <div className="min-h-14">{changed && <SlideConfirm label="Slide to confirm" busy={false} onDone={() => { save.mutate(draft); onDone() }} />}</div>
      </div>
    </div>
  )
}

/** Where a member makes the card their own: try each colour on the real card, then slide to confirm. Nothing changes until then. */
export function CardStudio({ card, open, onClose }: { card: Card; open: boolean; onClose: () => void }) {
  return <Window open={open} onClose={onClose} title="Customize your card">{open && <Studio card={card} onDone={onClose} />}</Window>
}

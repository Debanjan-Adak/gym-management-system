import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { SlideConfirm } from '@/components/shared/SlideConfirm'
import { useUnsaved, Window } from '@/components/shared/Window'
import { supabase } from '@/lib/supabase/client'
import { useUserId } from '../api'
import { cardColour, COLOUR_NAMES } from './cardColour'
import { CARD_H, CARD_W } from './drawCard'
import { HoloCard } from './HoloCard'
import type { useMemberCard } from './useMemberCard'
import { ARCS } from './welcomeCard'

type Card = ReturnType<typeof useMemberCard>

/** One finish on offer: a small blank card in its colour, with the same arcs as the real one. */
function Swatch({ colour, on, onPick }: { colour: string; on: boolean; onPick: () => void }) {
  const name = colour[0].toUpperCase() + colour.slice(1)
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onPick} className="kit-press flex min-w-0 flex-col items-center gap-2 rounded-[var(--radius-md)] text-base font-semibold">
      <svg viewBox={`0 0 ${CARD_W} ${CARD_H}`} aria-hidden="true" style={{ backgroundColor: `var(--ref-${colour})` }}
        className={`w-full rounded-[var(--radius-sm)] text-[var(--pass-ink)] ${on ? 'outline-2 outline-offset-2 outline-foreground' : ''}`}>
        {ARCS.radii.map((r) => <circle key={r} cx={ARCS.cx} cy={ARCS.cy} r={r} fill="currentColor" opacity={0.08} />)}
      </svg>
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
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('profiles').update({ card_colour: draft }).eq('id', userId)
      if (error) throw error
    },
    onSuccess: () => {
      qc.setQueryData(key, (before: object | undefined) => ({ ...before, card_colour: draft }))
      onDone()
    },
  })
  useUnsaved(changed && !save.isSuccess)
  const { drawAs } = card
  const draw = useMemo(() => drawAs && ((canvas: HTMLCanvasElement) => drawAs(canvas, draft)), [drawAs, draft])
  return (
    <div className="flex flex-col gap-6">
      {/* A new key per colour: the light sweeps over the card each time it changes. */}
      {draw && <HoloCard key={draft} draw={draw} label={`Your card in ${draft}`} />}
      <div role="radiogroup" aria-label="Card colour" className="grid grid-cols-3 gap-4">
        {COLOUR_NAMES.map((c) => <Swatch key={c} colour={c} on={c === draft} onPick={() => setDraft(c)} />)}
      </div>
      <div className="flex flex-col gap-2">
        {save.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save your card. Try again.</p>}
        {/* Nothing to confirm while the colour is the one they have; the room stays, so the window keeps its height. */}
        <div className="min-h-14">{changed && <SlideConfirm label="Slide to confirm" busy={save.isPending} onDone={() => save.mutate()} />}</div>
      </div>
    </div>
  )
}

/** Where a member makes the card their own: try each colour on the real card, then slide to confirm. Nothing changes until then. */
export function CardStudio({ card, open, onClose }: { card: Card; open: boolean; onClose: () => void }) {
  return <Window open={open} onClose={onClose} title="Design your card">{open && <Studio card={card} onDone={onClose} />}</Window>
}

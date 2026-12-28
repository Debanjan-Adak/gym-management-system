import { Plus, type Icon } from '@phosphor-icons/react'
import { useState } from 'react'
import type { Tone } from '@/components/kit/types'
import { Digits } from '@/components/shared/Figure'
import { kc } from './days'

/** A meal: its icon, name and calories. The card opens it (onOpen); the + over its corner adds food to it (onAdd). */
export function MealTile({ tone, label, Icon, kcal, empty, onOpen, onAdd }: { tone: Tone; label: string; Icon: Icon; kcal: number; empty: boolean; onOpen: () => void; onAdd: () => void }) {
  // The icon bounces once when this meal's calories change while it is on screen: never on first showing.
  const [was, setWas] = useState(kcal)
  const [changes, setChanges] = useState(0)
  if (was !== kcal) { setWas(kcal); setChanges(changes + 1) }
  return (
    <div className={`kit-tone-${tone} kit-block kit-openable relative flex min-h-36 min-w-0 flex-col justify-between gap-6 rounded-[var(--radius-lg)] p-4 max-[359px]:px-3`}>
      <button type="button" aria-haspopup="dialog" onClick={onOpen} aria-label={`${label}, ${kc(kcal)} kilocalories. ${empty ? 'Add food' : 'See foods'}`} className="kit-cover" />
      {/* 44px around a 20px glyph, its centre level with the meal icon's and its edge on the same inset. */}
      <button type="button" aria-haspopup="dialog" aria-label={`Add food to ${label}`} onClick={onAdd}
        className="absolute right-1 top-2 grid size-11 min-h-0 place-items-center rounded-full hover:bg-transparent focus-visible:outline-2 focus-visible:outline-[var(--kit-fg)] max-[359px]:right-0">
        <Plus size={20} weight="bold" aria-hidden="true" />
      </button>
      <span key={changes} aria-hidden="true" className={`flex size-7 shrink-0 ${changes ? 'meal-bump' : ''}`}><Icon size={28} weight="fill" /></span>
      <div aria-hidden="true" className="flex flex-col gap-1 [container-type:inline-size]">
        <p className="text-base leading-6">{label}</p>
        <p className={`whitespace-nowrap text-[length:clamp(1.75rem,22cqi,2rem)] font-bold leading-9 tabular-nums ${empty ? 'text-[color-mix(in_srgb,var(--kit-fg)_80%,var(--kit-bg))]' : ''}`}>
          <Digits text={kc(kcal)} /><span className="ml-1 text-base">kcal</span>
        </p>
      </div>
    </div>
  )
}

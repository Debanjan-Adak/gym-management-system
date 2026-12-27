import { Plus, type Icon } from '@phosphor-icons/react'
import { useState } from 'react'
import { RoundButton } from '@/components/kit/RoundButton'
import type { Tone } from '@/components/kit/types'
import { DotText } from '@/components/shared/Figure'
import { dots, kc } from './days'

/** A macro, the key to the calorie bar: icon, name, grams eaten, and the target under it. */
export function MacroTile({ tone, label, Icon, eaten, goal, fit }: { tone: Tone; label: string; Icon: Icon; eaten: number; goal?: number; fit: string }) {
  const g = Math.round(eaten)
  return (
    <div role="group" aria-label={`${label}: ${g}${goal == null ? '' : ` of ${Math.round(goal)}`} grams`} className={`kit-tone-${tone} kit-block min-w-0 rounded-[var(--radius-lg)] p-2`}>
      <div aria-hidden="true" className="flex flex-col gap-1 [container-type:inline-size]">
        <Icon size={24} weight="fill" />
        <p className="text-base leading-5">{label}</p>
        <p className="dot-num whitespace-nowrap py-1" style={dots(fit, '1rem', '2.75rem')}><DotText value={String(g)} /><span className="ml-1 font-[family-name:var(--font-body)] text-base font-bold">g</span></p>
        {goal != null && <p className="text-base leading-5">of {Math.round(goal)}</p>}
      </div>
    </div>
  )
}

/** A meal: its icon and add button, its name, and its calories. Tap the card for the foods in it. */
export function MealTile({ tone, label, Icon, kcal, fit, onOpen, onAdd }: { tone: Tone; label: string; Icon: Icon; kcal: number; fit: string; onOpen: () => void; onAdd: () => void }) {
  // The icon bounces once when this meal's calories change while it is on screen: never on first showing.
  const [was, setWas] = useState(kcal)
  const [changes, setChanges] = useState(0)
  if (was !== kcal) { setWas(kcal); setChanges(changes + 1) }
  const figure = kc(kcal)
  return (
    <div className={`kit-tone-${tone} kit-block kit-openable relative flex min-w-0 flex-col gap-1 rounded-[var(--radius-lg)] p-3 max-[359px]:px-2`}>
      <button type="button" onClick={onOpen} aria-label={`${label}, ${figure} kilocalories`} className="kit-cover" />
      <div className="flex items-center justify-between gap-2">
        <span key={changes} className={`flex ${changes ? 'meal-bump' : ''}`}><Icon size={32} weight="fill" aria-hidden="true" /></span>
        <RoundButton label={`Add food to ${label}`} Icon={Plus} onClick={onAdd} className="z-10" />
      </div>
      <p className="text-base font-bold leading-5">{label}</p>
      <div className="[container-type:inline-size]">
        <p aria-hidden="true" className={`dot-num whitespace-nowrap py-1 ${kcal ? '' : 'opacity-70'}`} style={dots(fit, '2.25rem', '3rem')}><DotText value={figure} /><span className="ml-1 font-[family-name:var(--font-body)] text-base font-bold">kcal</span></p>
      </div>
    </div>
  )
}

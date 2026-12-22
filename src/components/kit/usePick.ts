import { useState, type MouseEvent, type PointerEvent } from 'react'

/** A click on a picture inside a card that is itself a link still opens the card. */
export const openCard = (e: MouseEvent<HTMLElement>) =>
  e.currentTarget.closest('.kit-block')?.querySelector<HTMLElement>('.kit-cover')?.click()

/** Which column of a chart is picked out: the one under the mouse, or the last one tapped. Null when none is. */
export function usePick() {
  const [over, setOver] = useState<number | null>(null)
  return {
    over,
    chart: { onClick: openCard, onPointerLeave: (e: PointerEvent) => { if (e.pointerType === 'mouse') setOver(null) } },
    column: (i: number, mouseOnly = false) => ({ onPointerEnter: (e: PointerEvent) => { if (!mouseOnly || e.pointerType === 'mouse') setOver(i) } }),
  }
}

import { useRef } from 'react'

/** Swipe left or right on the page body to move to the next or previous tab. Only a mostly-horizontal pull of 64px or more counts,
 *  so scrolling is untouched. Spread the result on the element that holds the tab's content. */
export function useSwipeTabs<T extends string>(ids: readonly T[], value: T, onChange: (id: T) => void) {
  const from = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: React.TouchEvent) => { from.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } },
    onTouchEnd: (e: React.TouchEvent) => {
      const s = from.current
      from.current = null
      if (!s) return
      const dx = e.changedTouches[0].clientX - s.x
      const dy = e.changedTouches[0].clientY - s.y
      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.5) return
      // Not while the touch began on something that scrolls sideways (a table, a chart).
      if ((e.target as HTMLElement).closest('[data-no-swipe], table, [role="grid"]')) return
      const next = ids[ids.indexOf(value) + (dx < 0 ? 1 : -1)]
      if (next) onChange(next)
    },
  }
}

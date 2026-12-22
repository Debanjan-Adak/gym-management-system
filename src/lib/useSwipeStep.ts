import { useRef, type TouchEvent } from 'react'
import { give } from './useRubberBand'

/** Swipe left for the next one, right for the one before (a month, a week). The content follows the finger a little, then
 *  springs back. Spread the result on the element that moves; it keeps the swipe from also changing tab or going back. */
export function useSwipeStep(onPrev: (() => void) | null, onNext: (() => void) | null) {
  const from = useRef<{ x: number; y: number; lock: 'x' | 'y' | null } | null>(null)
  const settle = (el: HTMLElement) => {
    el.style.transition = 'translate var(--dur-move) var(--ease-out)'
    el.style.translate = ''
  }
  return {
    'data-no-swipe': true,
    style: { touchAction: 'pan-y' } as const,
    onTouchStart: (e: TouchEvent) => { from.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, lock: null } : null },
    onTouchMove: (e: TouchEvent<HTMLElement>) => {
      const p = from.current
      if (!p) return
      const dx = e.touches[0].clientX - p.x
      const dy = e.touches[0].clientY - p.y
      if (!p.lock && Math.max(Math.abs(dx), Math.abs(dy)) > 10) p.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (p.lock !== 'x' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
      e.currentTarget.style.transition = 'none'
      e.currentTarget.style.translate = `${Math.sign(dx) * give(Math.abs(dx))}px`
    },
    onTouchEnd: (e: TouchEvent<HTMLElement>) => {
      const p = from.current
      from.current = null
      settle(e.currentTarget)
      if (p?.lock !== 'x') return
      const dx = e.changedTouches[0].clientX - p.x
      if (dx > 56) onPrev?.()
      else if (dx < -56) onNext?.()
    },
    onTouchCancel: (e: TouchEvent<HTMLElement>) => { from.current = null; settle(e.currentTarget) },
  }
}

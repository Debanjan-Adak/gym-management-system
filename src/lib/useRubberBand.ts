import { useEffect, type RefObject } from 'react'

/** How far a row gives when it is pulled `d` px past its end: easy at first, then harder, never more than 96px. */
export const give = (d: number) => (96 * d) / (d + 160)

/** A sideways row of cards that stretches a little when pulled past its first or last card, and springs back on release.
 *  The row needs overscroll-x-none, or iPhones would add their own stretch on top. */
export function useRubberBand(track: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = track.current
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let from: { x: number; y: number } | null = null
    let pulled = false
    const start = (e: TouchEvent) => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null }
    const move = (e: TouchEvent) => {
      if (!from) return
      const x = e.touches[0].clientX
      const dx = x - from.x
      if (!pulled && Math.abs(e.touches[0].clientY - from.y) > Math.abs(dx)) return
      const atStart = el.scrollLeft <= 1
      const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 1
      if ((dx > 0 && atStart) || (dx < 0 && atEnd)) {
        pulled = true
        el.style.transition = 'none'
        el.style.transform = `translateX(${Math.sign(dx) * give(Math.abs(dx))}px)`
      } else {
        // Still scrolling: the pull is measured from where the row reaches its end.
        from.x = x
        if (pulled) end()
      }
    }
    const end = () => {
      if (!pulled) return
      pulled = false
      el.style.transition = 'transform var(--dur-move) var(--ease-out)'
      el.style.transform = ''
    }
    const stop = () => { from = null; end() }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: true })
    el.addEventListener('touchend', stop)
    el.addEventListener('touchcancel', stop)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', stop)
      el.removeEventListener('touchcancel', stop)
    }
  }, [track])
}

import { useRef } from 'react'
import { gsap } from 'gsap'

/** Swipe left or right on the page body to change tab. The content follows the finger; let go past a quarter of the width (or flick)
 *  and it slides out as the next tab slides in, otherwise it springs back. Scrolling up and down is untouched.
 *  Spread the result on the element that holds the tab's content. */
export function useSwipeTabs<T extends string>(ids: readonly T[], value: T, onChange: (id: T) => void) {
  const el = useRef<HTMLDivElement>(null)
  const s = useRef<{ x: number; y: number; t: number; lock: 'x' | 'y' | null } | null>(null)
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const target = (dx: number) => ids[ids.indexOf(value) + (dx < 0 ? 1 : -1)]
  const settle = () => gsap.to(el.current, { x: 0, duration: calm() ? 0 : 0.45, ease: 'elastic.out(1, 0.75)', clearProps: 'transform' })
  const end = (e: React.PointerEvent) => {
    const p = s.current
    s.current = null
    if (!p || p.lock !== 'x') return
    const dx = e.clientX - p.x
    const w = el.current?.offsetWidth ?? 360
    const fast = Math.abs(dx) / Math.max(1, performance.now() - p.t) > 0.5
    const next = target(dx)
    if (!next || (Math.abs(dx) < w * 0.25 && !fast)) { settle(); return }
    if (calm()) { gsap.set(el.current, { x: 0 }); onChange(next); return }
    const dir = dx < 0 ? -1 : 1
    gsap.to(el.current, { x: dir * w, duration: 0.2, ease: 'power2.in', onComplete: () => { onChange(next); gsap.fromTo(el.current, { x: -dir * w * 0.4, opacity: 0.4 }, { x: 0, opacity: 1, duration: 0.32, ease: 'power3.out', clearProps: 'transform,opacity' }) } })
  }
  return {
    ref: el,
    style: { touchAction: 'pan-y' } as const,
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return
      // Not while the touch began on something that scrolls sideways (a table, a chart) or a swipe row.
      if ((e.target as HTMLElement).closest('[data-no-swipe], table, [role="grid"], [data-swipe-row]')) return
      gsap.killTweensOf(el.current)
      s.current = { x: e.clientX, y: e.clientY, t: performance.now(), lock: null }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = s.current
      if (!p) return
      const dx = e.clientX - p.x
      if (!p.lock) {
        if (Math.abs(dx) < 10 && Math.abs(e.clientY - p.y) < 10) return
        p.lock = Math.abs(dx) > Math.abs(e.clientY - p.y) * 1.5 ? 'x' : 'y'
        if (p.lock === 'x') { try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointer gone */ } }
      }
      if (p.lock !== 'x') return
      // Where there is no tab to go to, the page resists instead of moving freely.
      gsap.set(el.current, { x: target(dx) ? dx : dx * 0.25 })
    },
    onPointerUp: end,
    onPointerCancel: end,
  }
}

import gsap from 'gsap'

/** True when the person asked their device for less motion: every animation here then skips to its end state. */
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A short sideways shake: "that was wrong". Pair it with a red border and a message, never use it alone. */
export function shake(el: Element | null) {
  if (!el || calm()) return
  gsap.killTweensOf(el)
  gsap.fromTo(el, { x: 0 }, { keyframes: { x: [-12, 10, -8, 6, -3, 0] }, duration: 0.45, ease: 'power2.out', clearProps: 'transform' })
}

/** Slides a row open or shut. `to` is in px (negative = left). */
export function slide(el: Element | null, to: number, onDone?: () => void) {
  if (!el) return
  gsap.to(el, { x: to, duration: calm() ? 0 : 0.28, ease: 'power3.out', onComplete: onDone })
}

export { gsap }

/** Lets an element be dragged anywhere with a finger or mouse; it tilts with the drag and springs back on release. Returns a cleanup. */
export function dragBack(el: HTMLElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}
  let sx = 0
  let sy = 0
  let on = false
  const down = (e: PointerEvent) => { on = true; sx = e.clientX; sy = e.clientY; gsap.killTweensOf(el); el.setPointerCapture(e.pointerId) }
  const move = (e: PointerEvent) => {
    if (!on) return
    const dx = e.clientX - sx
    const dy = e.clientY - sy
    gsap.set(el, { x: dx, y: dy, rotation: Math.max(-12, Math.min(12, dx / 12)) })
  }
  const up = () => { if (!on) return; on = false; gsap.to(el, { x: 0, y: 0, rotation: 0, duration: 0.7, ease: 'elastic.out(1, 0.6)' }) }
  el.style.touchAction = 'none'
  el.style.cursor = 'grab'
  el.addEventListener('pointerdown', down)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
  return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); gsap.set(el, { clearProps: 'all' }) }
}

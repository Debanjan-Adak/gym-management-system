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

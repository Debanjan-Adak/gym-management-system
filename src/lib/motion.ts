import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'

gsap.registerPlugin(CustomEase)

/** Curves and durations for GSAP. The CSS twins live in styles/tokens.css (--ease-out, --ease-in-out, --dur-*): change both together. */
/** Things entering, leaving or answering input (the same curve as --ease-out). */
export const EASE_OUT = CustomEase.create('markrOut', '0.32,0.72,0,1')
/** Things moving or resizing while they stay on screen (the same curve as --ease-in-out). */
export const EASE_IN_OUT = CustomEase.create('markrInOut', '0.77,0,0.175,1')
/** Seconds. press = --dur-press, menu = --dur-menu-in, sheet = --dur-sheet, move = --dur-move. */
export const DUR = { press: 0.15, menu: 0.16, sheet: 0.26, move: 0.25 } as const

/** A swipe between the bottom bar's pages (GestureShell). On letting go the strip starts at the finger's speed and settles with
 *  no bounce: ms = lead * distance / speed, kept between min and max, and `rest` when the finger stood still. */
export const GLIDE = { min: 100, max: 300, rest: 280, lead: 2.5, /** The two handles' times on the curve: the speed only falls after a flick. */ handles: [0.3, 0.6], /** px/ms from which a release is a flick. */ flick: 0.3, /** px between two pages, as between the Home cards. */ gap: 8 } as const

/** A CSS duration token read as milliseconds (so the JS that waits for an exit and the CSS that plays it can't drift apart). */
export function cssMs(token: string, fallback = 200) {
  if (typeof document === 'undefined') return fallback
  const v = getComputedStyle(document.documentElement).getPropertyValue(token).trim()
  const n = parseFloat(v)
  return Number.isFinite(n) ? (v.endsWith('ms') ? n : n * 1000) : fallback
}

/** True when the person asked their device for less motion: every animation here then skips to its end state. */
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A short buzz under the finger, on phones that allow it (Android; an iPhone ignores it). Only with something visible on screen. */
export const buzz = (pattern: number | number[] = 10) => { if (!calm()) navigator.vibrate?.(pattern) }

/** A short sideways shake: "that was wrong". Pair it with a red border and a message, never use it alone. */
export function shake(el: Element | null) {
  if (!el || calm()) return
  buzz([20, 40, 20])
  gsap.killTweensOf(el)
  gsap.fromTo(el, { x: 0 }, { keyframes: { x: [-12, 10, -8, 6, -3, 0] }, duration: 0.36, ease: EASE_OUT, clearProps: 'transform' })
}

/** Slides a row open or shut. `to` is in px (negative = left). */
export function slide(el: Element | null, to: number, onDone?: () => void) {
  if (!el) return
  gsap.to(el, { x: to, duration: calm() ? 0 : DUR.move, ease: EASE_OUT, onComplete: onDone })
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

/** After a date is picked from a title row, the page goes back to its top, where the change shows. */
export const toTop = () => window.scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' })

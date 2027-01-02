// One tooltip for every icon-only button and link, named by its aria-label: after 600ms under a mouse, at once while moving
// from one to the next, at once on keyboard focus, never on touch. `data-tip` gives anything else a line of its own.
// Importing this file is enough.

const WAIT = 600
/** Moving to a neighbour within this long of leaving one skips the wait. */
const WARM = 300

let tip: HTMLDivElement | null = null
let owner: Element | null = null
let timer = 0
let left = -WARM
/** The button just clicked and where it was: no tip again until the pointer has left it, even if a window came and went over it. */
let pressed: { el: Element; box: DOMRect } | null = null

/** Something with a `data-tip`, or a small button or link with a name and no words of its own. */
function named(from: EventTarget | null) {
  const el = from instanceof Element ? from.closest('[data-tip], button[aria-label], a[aria-label]') : null
  if (el?.hasAttribute('data-tip')) return el
  if (!el || el.textContent?.trim() || el.matches('[role=switch], [role=checkbox], [role=combobox], .kit-cover')) return null
  const box = el.getBoundingClientRect()
  return box.width <= 64 && box.height <= 64 ? el : null
}

function hide() {
  clearTimeout(timer)
  if (tip?.isConnected) { left = performance.now(); tip.remove() }
  owner = null
}

function show(el: Element, now: boolean) {
  if (el === owner) return
  const warm = !!tip?.isConnected || performance.now() - left < WARM
  hide()
  owner = el
  const draw = () => {
    // Not while its own menu is open, nor after the button has gone.
    if (!el.isConnected || el.getAttribute('aria-expanded') === 'true') return
    tip ??= Object.assign(document.createElement('div'), { className: 'tip', ariaHidden: 'true' })
    tip.textContent = el.getAttribute('data-tip') ?? el.getAttribute('aria-label')
    tip.toggleAttribute('data-now', now || warm)
    // Measured from the left edge: where it stood last must not squeeze it onto a second line.
    tip.style.left = '0'
    document.body.append(tip)
    const at = el.getBoundingClientRect()
    const { offsetWidth: w, offsetHeight: h } = tip
    const below = at.bottom + 8 + h <= innerHeight
    tip.style.left = `${Math.max(16, Math.min(at.left + (at.width - w) / 2, document.documentElement.clientWidth - w - 16))}px`
    tip.style.top = `${below ? at.bottom + 8 : at.top - 8 - h}px`
  }
  if (now || warm) draw()
  else timer = window.setTimeout(draw, WAIT)
}

if (typeof document !== 'undefined') {
  const on = (type: string, run: (e: Event) => void) => document.addEventListener(type, run, true)
  on('pointerover', (e) => {
    if ((e as PointerEvent).pointerType !== 'mouse') return
    const el = named(e.target)
    if (el && el === pressed?.el) return
    if (el) show(el, false)
    else if (owner) hide()
  })
  on('pointerout', (e) => { if (!(e as PointerEvent).relatedTarget) hide() })
  on('focusin', (e) => {
    const el = named(e.target)
    // A window focuses its close button by itself; only a keyboard move names it.
    if (el?.matches(':focus-visible') && !el.closest('[role=dialog]:focus-within > :first-child')) show(el, true)
  })
  on('pointerdown', (e) => {
    const el = named(e.target)
    pressed = el && { el, box: el.getBoundingClientRect() }
    hide()
  })
  on('pointermove', (e) => {
    if (!pressed) return
    const { clientX: x, clientY: y } = e as PointerEvent
    const { left: l, right: r, top: t, bottom: b } = pressed.box
    if (x < l || x > r || y < t || y > b) pressed = null
  })
  for (const type of ['focusout', 'keydown', 'scroll']) on(type, hide)
}
